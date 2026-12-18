// Phase 2 data migration: from stored day/slot documents to computed slots.
//
//   npm run migrate:slots -w @nail-cabin/backend -- --dry-run     report only, writes nothing
//   npm run migrate:slots -w @nail-cabin/backend                  apply (asks to type "yes")
//   npm run migrate:slots -w @nail-cabin/backend -- --finalize    also rename dailyslots -> dailyslots_legacy
//
// What it does (safe to run more than once):
//   1. Adds the new fields to bookings that don't have them yet: reference,
//      startsAt, seat (1), source ("online"), holdsSlot (false only when
//      cancelled). Existing values are never overwritten, nothing is deleted.
//      A cancelled booking still marked as holding its slot is corrected.
//   2. Stops if two active bookings share a date + time, and lists them for
//      you to resolve (cancel one in Admin), before any index is created.
//   3. Drops the old unique index { dateId, slotId } and creates the new ones
//      (one active booking per date + time + seat, unique references).
//   4. Creates the schedule settings (09:00-21:00 every day, 60 min) if missing.
//   5. With --finalize: renames `dailyslots` to `dailyslots_legacy` (kept until
//      you decide to drop it). Run this only after the new backend is live.
//
// Rollback: the old fields are untouched, so the previous backend keeps
// working on migrated data, except that it would need its old index back:
//   db.bookings.createIndex({ dateId: 1, slotId: 1 }, { unique: true })
// and, after --finalize, db.dailyslots_legacy.renameCollection("dailyslots").
import "dotenv/config";
import readline from "node:readline/promises";
import mongoose from "mongoose";
import { zonedDateTime } from "@nail-cabin/shared";
import { BookingModel } from "../src/models/Booking.js";
import { ScheduleSettingsModel } from "../src/models/ScheduleSettings.js";
import { newReference } from "../src/services/tokens.js";
import { databaseHost } from "./lib/db-target.js";

const OLD_INDEX = "dateId_1_slotId_1";

export interface Conflict {
  bookingDate: string;
  startTime: string;
  bookings: {
    _id: string;
    reference?: string;
    bookingStatus: string;
    customerId: string;
  }[];
}

export interface MigrationReport {
  totalBookings: number;
  bookingsToUpdate: number;
  holdsSlotCorrected: number;
  conflicts: Conflict[];
  oldIndexDropped: boolean;
  settingsCreated: boolean;
  legacyRenamed: boolean;
  applied: boolean;
}

type RawBooking = {
  _id: mongoose.Types.ObjectId;
  customerId: mongoose.Types.ObjectId;
  bookingDate: string;
  startTime: string;
  bookingStatus?: string;
  reference?: string;
  startsAt?: Date;
  seat?: number;
  source?: string;
  holdsSlot?: boolean;
};

export async function migrate(options: {
  dryRun: boolean;
  finalize?: boolean;
}): Promise<MigrationReport> {
  const db = mongoose.connection.db!;
  const bookings = BookingModel.collection;
  const all = (await bookings
    .find(
      {},
      {
        projection: {
          customerId: 1,
          bookingDate: 1,
          startTime: 1,
          bookingStatus: 1,
          reference: 1,
          startsAt: 1,
          seat: 1,
          source: 1,
          holdsSlot: 1,
        },
      },
    )
    .toArray()) as unknown as RawBooking[];

  const usedReferences = new Set(
    all.map((b) => b.reference).filter(Boolean) as string[],
  );
  const updates: {
    _id: mongoose.Types.ObjectId;
    set: Record<string, unknown>;
  }[] = [];
  let holdsSlotCorrected = 0;

  // The state each booking will have after the migration.
  const planned = all.map((b) => {
    const set: Record<string, unknown> = {};
    const cancelled = b.bookingStatus === "cancelled";
    if (!b.reference) {
      let reference: string;
      do reference = newReference();
      while (usedReferences.has(reference));
      usedReferences.add(reference);
      set.reference = reference;
    }
    if (!b.startsAt) set.startsAt = zonedDateTime(b.bookingDate, b.startTime);
    if (b.seat == null) set.seat = 1;
    if (!b.source) set.source = "online";
    if (b.holdsSlot == null) set.holdsSlot = !cancelled;
    else if (b.holdsSlot && cancelled) {
      set.holdsSlot = false;
      holdsSlotCorrected++;
    }
    if (Object.keys(set).length) updates.push({ _id: b._id, set });
    return { ...b, ...set } as RawBooking;
  });

  // Two active bookings on the same date + time + seat would break the new
  // unique index: these come from the old duplicate-day bug.
  const groups = new Map<string, RawBooking[]>();
  for (const b of planned.filter((b) => b.holdsSlot)) {
    const key = `${b.bookingDate}|${b.startTime}|${b.seat ?? 1}`;
    groups.set(key, [...(groups.get(key) ?? []), b]);
  }
  const conflicts: Conflict[] = [...groups.values()]
    .filter((g) => g.length > 1)
    .map((g) => ({
      bookingDate: g[0].bookingDate,
      startTime: g[0].startTime,
      bookings: g.map((b) => ({
        _id: String(b._id),
        reference: b.reference,
        bookingStatus: b.bookingStatus ?? "confirmed",
        customerId: String(b.customerId),
      })),
    }));

  const existingIndexes = await bookings.indexes().catch(() => []);
  const hasOldIndex = existingIndexes.some((i) => i.name === OLD_INDEX);
  const hasSettings =
    (await ScheduleSettingsModel.collection.countDocuments({
      key: "default",
    })) > 0;
  const collections = (
    await db.listCollections({}, { nameOnly: true }).toArray()
  ).map((c) => c.name);
  const canRename =
    Boolean(options.finalize) &&
    collections.includes("dailyslots") &&
    !collections.includes("dailyslots_legacy");

  const report: MigrationReport = {
    totalBookings: all.length,
    bookingsToUpdate: updates.length,
    holdsSlotCorrected,
    conflicts,
    oldIndexDropped: hasOldIndex,
    settingsCreated: !hasSettings,
    legacyRenamed: canRename,
    applied: false,
  };
  if (options.dryRun || conflicts.length) return report;

  // 1. new fields ($set only on the fields each booking is missing)
  for (let i = 0; i < updates.length; i += 500) {
    await bookings.bulkWrite(
      updates.slice(i, i + 500).map((u) => ({
        updateOne: { filter: { _id: u._id }, update: { $set: u.set } },
      })),
      { ordered: true },
    );
  }
  // 2. indexes: the old one would reject new bookings (they have no dateId/slotId)
  if (hasOldIndex) await bookings.dropIndex(OLD_INDEX);
  await BookingModel.createIndexes();
  // 3. settings
  if (!hasSettings)
    await ScheduleSettingsModel.create({ updatedBy: "migration" });
  await ScheduleSettingsModel.createIndexes();
  // 4. keep the old slot documents, out of the way
  if (canRename) await db.renameCollection("dailyslots", "dailyslots_legacy");

  return { ...report, applied: true };
}

/* ---------------------------------- CLI ---------------------------------- */

function print(report: MigrationReport, dryRun: boolean) {
  console.log(
    [
      `Bookings:            ${report.totalBookings}`,
      `To update:           ${report.bookingsToUpdate} (new fields added, nothing overwritten)`,
      `Cancelled but held:  ${report.holdsSlotCorrected} (will be released)`,
      `Old index:           ${report.oldIndexDropped ? `${OLD_INDEX} will be dropped` : "not present"}`,
      `Schedule settings:   ${report.settingsCreated ? "will be created (09:00-21:00 daily, 60 min)" : "already present"}`,
      `dailyslots:          ${report.legacyRenamed ? "will be renamed to dailyslots_legacy" : "unchanged"}`,
    ].join("\n"),
  );
  if (report.conflicts.length) {
    console.log(
      `\n${report.conflicts.length} double booking(s) found. Resolve them first (cancel one booking each in Admin):`,
    );
    for (const c of report.conflicts) {
      console.log(`  ${c.bookingDate} ${c.startTime}`);
      for (const b of c.bookings)
        console.log(
          `    booking ${b._id} (${b.bookingStatus}, customer ${b.customerId})`,
        );
    }
    console.log("\nNothing was written.");
  } else if (dryRun) console.log("\nDry run: nothing was written.");
}

async function cli() {
  const args = new Set(process.argv.slice(2));
  const dryRun = args.has("--dry-run");
  const finalize = args.has("--finalize");
  const uri = process.env.MONGO_URI;
  if (!uri) throw new Error("MONGO_URI is not set.");

  console.log(
    `Target database: ${databaseHost(uri)}${dryRun ? " (dry run)" : ""}\n`,
  );
  await mongoose.connect(uri, {
    user: process.env.MONGO_USER || undefined,
    pass: process.env.MONGO_PASS || undefined,
    serverSelectionTimeoutMS: 10_000,
    autoIndex: false,
  });

  const preview = await migrate({ dryRun: true, finalize });
  print(preview, dryRun);
  if (dryRun || preview.conflicts.length) {
    process.exitCode = preview.conflicts.length ? 2 : 0;
    return;
  }

  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  const answer = await rl.question(
    `\nApply these changes to ${databaseHost(uri)}? Type "yes" to continue: `,
  );
  rl.close();
  if (answer.trim() !== "yes") {
    console.log("Aborted. Nothing was written.");
    return;
  }
  const result = await migrate({ dryRun: false, finalize });
  console.log(
    result.applied ? "\nMigration applied." : "\nNothing was written.",
  );
}

if (
  process.argv[1]
    ?.replace(/\\/g, "/")
    .endsWith("scripts/migrate-to-computed-slots.ts")
) {
  cli()
    .catch((error) => {
      console.error(
        `Error: ${error instanceof Error ? error.message : String(error)}`,
      );
      process.exitCode = 1;
    })
    .finally(() => mongoose.disconnect().catch(() => {}));
}
