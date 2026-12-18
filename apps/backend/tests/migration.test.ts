// The Phase 2 migration on a fixture shaped like the production data.
import { beforeEach, describe, expect, it } from "vitest";
import mongoose from "mongoose";
import { BookingModel } from "../src/models/Booking.js";
import { ScheduleSettingsModel } from "../src/models/ScheduleSettings.js";
import { migrate } from "../scripts/migrate-to-computed-slots.js";
import { book, inDays } from "./helpers.js";

const db = () => mongoose.connection.db!;
const oid = () => new mongoose.Types.ObjectId();

/** Old-style records: what the pre-Phase 2 backend wrote. */
function oldBooking(over: Record<string, unknown>) {
  return {
    _id: oid(),
    dateId: oid(),
    slotId: oid(),
    customerId: oid(),
    bookingDate: "2026-12-01",
    startTime: "10:00",
    endTime: "11:00",
    bookingStatus: "confirmed",
    notes: null,
    isDeleted: false,
    createdTimestamp: 1_764_000_000_000,
    updatedTimestamp: null,
    cancelledTimestamp: null,
    ...over,
  };
}

beforeEach(async () => {
  // Reproduce the production layout: old index, no new ones, no settings.
  await BookingModel.collection.dropIndexes();
  await BookingModel.collection.deleteMany({});
  await ScheduleSettingsModel.collection.deleteMany({});
  for (const name of ["dailyslots", "dailyslots_legacy"])
    if (await db().listCollections({ name }).hasNext())
      await db().dropCollection(name);
  await BookingModel.collection.createIndex(
    { dateId: 1, slotId: 1 },
    { unique: true },
  );
  await db()
    .collection("dailyslots")
    .insertOne({ date: "2026-12-01", slots: [] });
});

describe("migrate-to-computed-slots", () => {
  it("dry run reports and writes nothing", async () => {
    await BookingModel.collection.insertMany([
      oldBooking({}),
      oldBooking({ startTime: "11:00", bookingStatus: "cancelled" }),
    ]);
    const before = await BookingModel.collection.find().toArray();

    const report = await migrate({ dryRun: true, finalize: true });
    expect(report).toMatchObject({
      totalBookings: 2,
      bookingsToUpdate: 2,
      conflicts: [],
      applied: false,
      oldIndexDropped: true,
    });
    expect(await BookingModel.collection.find().toArray()).toEqual(before);
    expect(await db().listCollections({ name: "dailyslots" }).hasNext()).toBe(
      true,
    );
  });

  it("adds the new fields without touching existing ones, then the app works on the data", async () => {
    const active = oldBooking({ bookingDate: inDays(30), startTime: "12:00" });
    const cancelled = oldBooking({
      bookingDate: inDays(30),
      startTime: "13:00",
      bookingStatus: "cancelled",
    });
    const done = oldBooking({
      startTime: "14:00",
      bookingStatus: "completed",
      notes: "keep me",
    });
    await BookingModel.collection.insertMany([active, cancelled, done]);

    const report = await migrate({ dryRun: false });
    expect(report.applied).toBe(true);

    const after = await BookingModel.collection.findOne({ _id: active._id });
    expect(after).toMatchObject({
      holdsSlot: true,
      seat: 1,
      source: "online",
      reference: expect.stringMatching(/^NC-/),
      // Old fields are untouched.
      dateId: active.dateId,
      slotId: active.slotId,
      bookingStatus: "confirmed",
      createdTimestamp: active.createdTimestamp,
    });
    expect(after!.startsAt.toISOString()).toBe(
      new Date(`${inDays(30)}T06:30:00.000Z`).toISOString(),
    ); // 12:00 IST
    expect(
      await BookingModel.collection.findOne({ _id: cancelled._id }),
    ).toMatchObject({ holdsSlot: false });
    expect(
      await BookingModel.collection.findOne({ _id: done._id }),
    ).toMatchObject({ notes: "keep me", holdsSlot: true });

    // Indexes swapped, settings created.
    const names = (await BookingModel.collection.indexes()).map((i) => i.name);
    expect(names).not.toContain("dateId_1_slotId_1");
    expect(names).toEqual(
      expect.arrayContaining(["slot_hold_unique", "reference_unique"]),
    );
    expect(await ScheduleSettingsModel.countDocuments()).toBe(1);

    // The migrated active booking now blocks its slot; the cancelled one doesn't.
    expect((await book({ date: inDays(30), startTime: "12:00" })).status).toBe(
      409,
    );
    expect((await book({ date: inDays(30), startTime: "13:00" })).status).toBe(
      201,
    );
    // Several new bookings (no dateId/slotId) no longer collide on the old index.
    expect((await book({ date: inDays(30), startTime: "15:00" })).status).toBe(
      201,
    );
  });

  it("stops on double bookings from the old bug and lists them, writing nothing", async () => {
    const a = oldBooking({ bookingDate: "2026-11-20", startTime: "10:00" });
    const b = oldBooking({
      bookingDate: "2026-11-20",
      startTime: "10:00",
      bookingStatus: "completed",
    });
    const c = oldBooking({
      bookingDate: "2026-11-20",
      startTime: "10:00",
      bookingStatus: "cancelled",
    });
    await BookingModel.collection.insertMany([a, b, c]);

    const report = await migrate({ dryRun: false });
    expect(report.applied).toBe(false);
    expect(report.conflicts).toHaveLength(1);
    expect(report.conflicts[0]).toMatchObject({
      bookingDate: "2026-11-20",
      startTime: "10:00",
    });
    expect(report.conflicts[0].bookings.map((x) => x._id).sort()).toEqual(
      [String(a._id), String(b._id)].sort(),
    );
    expect(
      await BookingModel.collection.findOne({ _id: a._id }),
    ).not.toHaveProperty("reference");
    expect(
      (await BookingModel.collection.indexes()).map((i) => i.name),
    ).toContain("dateId_1_slotId_1");

    // After the owner cancels one of them, the migration goes through.
    await BookingModel.collection.updateOne(
      { _id: a._id },
      { $set: { bookingStatus: "cancelled" } },
    );
    expect((await migrate({ dryRun: false })).applied).toBe(true);
  });

  it("is safe to run again; --finalize keeps the old slots as dailyslots_legacy", async () => {
    await BookingModel.collection.insertOne(oldBooking({}));
    await migrate({ dryRun: false });
    const first = await BookingModel.collection.findOne({});

    // A booking cancelled by the old backend after the first run is released.
    await BookingModel.collection.updateOne(
      { _id: first!._id },
      { $set: { bookingStatus: "cancelled" } },
    );
    const second = await migrate({ dryRun: false, finalize: true });
    expect(second).toMatchObject({
      bookingsToUpdate: 1,
      holdsSlotCorrected: 1,
      applied: true,
      legacyRenamed: true,
    });
    const again = await BookingModel.collection.findOne({});
    expect(again!.reference).toBe(first!.reference);
    expect(again!.holdsSlot).toBe(false);
    expect(
      await db().listCollections({ name: "dailyslots_legacy" }).hasNext(),
    ).toBe(true);
    expect(await db().listCollections({ name: "dailyslots" }).hasNext()).toBe(
      false,
    );
  });
});
