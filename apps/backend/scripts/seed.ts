// Fill a LOCAL database with realistic demo data.
//
//   npm run seed              add data (refuses if bookings already exist)
//   npm run seed -- --reset   wipe the demo collections first, then add data
//   npm run seed -- --dry-run show what would be written, write nothing
//
// Creates 30 customers, a slot calendar for the past 30 and next 14 days,
// about 120 bookings across those days and a payment for every completed
// booking. The data is the same on every run (fixed random seed).
//
// It refuses to run unless MONGO_URI points at this machine: it can never
// touch production.
import "dotenv/config";
import mongoose from "mongoose";
import {
  PAYMENT_MODES,
  TIMEZONE,
  type BookingStatus,
  type PaymentMode,
} from "@nail-cabin/shared";
import CustomerModel from "../models/Customer.model.js";
import DailySlotModel from "../models/Slots.model.js";
import BookingModel from "../models/Bookings.model.js";
import PaymentModel from "../models/Payments.model.js";
import { databaseHost, isLocalDatabase } from "./lib/db-target.js";

const args = new Set(process.argv.slice(2));
const RESET = args.has("--reset");
const DRY_RUN = args.has("--dry-run");

const PAST_DAYS = 30;
const FUTURE_DAYS = 14;
const CUSTOMER_COUNT = 30;
const OPEN_HOUR = 9;
const CLOSE_HOUR = 21;
const DAY_MS = 24 * 60 * 60 * 1000;

/* --------------------------- deterministic random -------------------------- */

// mulberry32: tiny seeded PRNG so every run produces the same data.
function createRandom(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const random = createRandom(20261218);
const int = (min: number, max: number) =>
  min + Math.floor(random() * (max - min + 1));
const pick = <T>(items: readonly T[]): T =>
  items[Math.floor(random() * items.length)];
function weighted<T>(entries: [T, number][]): T {
  let roll = random() * entries.reduce((sum, [, w]) => sum + w, 0);
  for (const [value, weight] of entries) {
    roll -= weight;
    if (roll < 0) return value;
  }
  return entries[entries.length - 1][0];
}
function shuffle<T>(items: T[]): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

/* --------------------------------- dates --------------------------------- */

const dateKeyFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: TIMEZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
/** YYYY-MM-DD of an instant, in the studio's time zone. */
const dateKey = (ms: number) => dateKeyFormatter.format(new Date(ms));
/** Epoch ms of HH:00 on a YYYY-MM-DD in the studio's time zone (IST, UTC+5:30, no DST). */
const istTime = (key: string, hour: number) =>
  Date.parse(`${key}T${String(hour).padStart(2, "0")}:00:00+05:30`);

/* ---------------------------------- data ---------------------------------- */

const FIRST_NAMES = [
  "Aanya",
  "Diya",
  "Ishita",
  "Kavya",
  "Meera",
  "Nisha",
  "Pooja",
  "Riya",
  "Sneha",
  "Tanvi",
  "Ananya",
  "Priya",
  "Shreya",
  "Neha",
  "Sakshi",
  "Aditi",
  "Rhea",
  "Simran",
  "Zoya",
  "Fatima",
  "Rohan",
  "Arjun",
  "Kabir",
  "Vikram",
  "Sana",
  "Isha",
  "Mitali",
  "Payal",
  "Nandini",
  "Gauri",
];
const LAST_NAMES = [
  "Sharma",
  "Patel",
  "Iyer",
  "Nair",
  "Kulkarni",
  "Deshmukh",
  "Joshi",
  "Mehta",
  "Reddy",
  "Gupta",
  "Khan",
  "Singh",
  "Bhosale",
  "Pawar",
  "Shah",
  "Rao",
  "Menon",
  "Chopra",
  "Kapoor",
  "Banerjee",
];
// Service prices (₹) until services become real records in Phase 2.
const PRICES = [499, 799, 999, 1299, 1499, 1999];
const NOTES = [
  "French tips",
  "Gel extensions",
  "Bridal set",
  "Nail art: florals",
  "Refill",
  null,
  null,
  null,
];

/* ---------------------------------- main ---------------------------------- */

async function main() {
  const uri = process.env.MONGO_URI;
  if (!uri)
    throw new Error(
      "MONGO_URI is not set. Copy apps/backend/.env.example to .env.",
    );
  const host = databaseHost(uri);
  if (!isLocalDatabase(uri)) {
    throw new Error(
      `Refusing to seed ${host}: seeding only runs against a database on this machine ` +
        "(localhost / 127.0.0.1). Start one with `docker compose up -d`.",
    );
  }
  console.log(
    `Target database: ${host}${DRY_RUN ? " (dry run: nothing will be written)" : ""}`,
  );

  await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });

  const existing = await BookingModel.estimatedDocumentCount();
  if (existing > 0 && !RESET && !DRY_RUN) {
    throw new Error(
      `The database already has ${existing} bookings. Run \`npm run seed -- --reset\` to replace the demo data.`,
    );
  }

  /* customers */
  const now = Date.now();
  const usedMobiles = new Set<string>();
  const customers = Array.from({ length: CUSTOMER_COUNT }, (_, i) => {
    let mobile: string;
    do
      mobile = `${pick(["9", "8", "7"])}${String(int(0, 999_999_999)).padStart(9, "0")}`;
    while (usedMobiles.has(mobile));
    usedMobiles.add(mobile);
    const first = FIRST_NAMES[i % FIRST_NAMES.length];
    const last = pick(LAST_NAMES);
    return {
      _id: new mongoose.Types.ObjectId(),
      customerName: `${first} ${last}`,
      customerMobile: mobile,
      customerEmail:
        random() < 0.6
          ? `${first}.${last}${i}@example.com`.toLowerCase()
          : null,
      isDeleted: false,
      createdTimestamp: now - (PAST_DAYS + int(5, 120)) * DAY_MS,
    };
  });
  // A few regulars get most of the bookings, like a real studio.
  const customerWeights: [(typeof customers)[number], number][] = customers.map(
    (c, i) => [c, i < 8 ? 4 : 1],
  );

  /* slot calendar + bookings */
  const today = dateKey(now);
  const dailySlots = [];
  const bookings = [];
  const payments = [];

  for (let offset = -PAST_DAYS; offset < FUTURE_DAYS; offset++) {
    const key = dateKey(istTime(today, 12) + offset * DAY_MS);
    const isPast = offset < 0;
    const slots = [];
    for (let h = OPEN_HOUR; h < CLOSE_HOUR; h++) {
      slots.push({
        _id: new mongoose.Types.ObjectId(),
        startTime: `${String(h).padStart(2, "0")}:00`,
        endTime: `${String(h + 1).padStart(2, "0")}:00`,
        isAvailable: true,
      });
    }

    // ~120 bookings over 44 days: busier on weekends, lighter in the future.
    const weekday = new Date(istTime(key, 12)).getUTCDay();
    const weekend = weekday === 0 || weekday === 6;
    const count = isPast
      ? int(weekend ? 3 : 2, weekend ? 6 : 4)
      : int(0, weekend ? 3 : 2);

    const day = {
      _id: new mongoose.Types.ObjectId(),
      date: key,
      slots,
      isDeleted: false,
      createdTimestamp: istTime(key, 0) - 7 * DAY_MS,
    };
    dailySlots.push(day);

    for (const slot of shuffle([...slots]).slice(0, count)) {
      const customer = weighted(customerWeights);
      const status: BookingStatus = isPast
        ? weighted<BookingStatus>([
            ["completed", 80],
            ["cancelled", 12],
            ["confirmed", 8],
          ])
        : weighted<BookingStatus>([
            ["confirmed", 90],
            ["cancelled", 10],
          ]);
      const startMs = istTime(key, Number(slot.startTime.slice(0, 2)));
      const createdTimestamp = Math.min(now, startMs - int(1, 10) * DAY_MS);

      // Today's code never frees a slot (cancel or not), so neither does the seed.
      slot.isAvailable = false;

      const booking = {
        _id: new mongoose.Types.ObjectId(),
        dateId: day._id,
        slotId: slot._id,
        customerId: customer._id,
        bookingDate: key,
        startTime: slot.startTime,
        endTime: slot.endTime,
        bookingStatus: status,
        notes: pick(NOTES),
        isDeleted: false,
        createdTimestamp,
        updatedTimestamp:
          status === "confirmed" ? null : Math.min(now, startMs + DAY_MS / 24),
        cancelledTimestamp:
          status === "cancelled" ? Math.min(now, startMs - DAY_MS / 2) : null,
      };
      bookings.push(booking);

      if (status === "completed") {
        payments.push({
          bookingId: booking._id,
          amount: pick(PRICES),
          paymentMode: weighted<PaymentMode>([
            ["upi", 60],
            ["cash", 30],
            ["card", 10],
          ]),
          paymentStatus: "completed" as const,
          createdTimestamp: startMs + DAY_MS / 24,
        });
      }
    }
  }

  const byStatus = bookings.reduce<Record<string, number>>((acc, b) => {
    acc[b.bookingStatus] = (acc[b.bookingStatus] ?? 0) + 1;
    return acc;
  }, {});
  const revenue = payments.reduce((sum, p) => sum + p.amount, 0);
  console.log(
    [
      `customers:  ${customers.length}`,
      `days:       ${dailySlots.length} (${dailySlots[0].date} .. ${dailySlots[dailySlots.length - 1].date})`,
      `bookings:   ${bookings.length} ${JSON.stringify(byStatus)}`,
      `payments:   ${payments.length} (₹${revenue.toLocaleString("en-IN")}; modes ${PAYMENT_MODES.join("/")})`,
    ].join("\n"),
  );

  if (DRY_RUN) return;

  if (RESET) {
    await PaymentModel.deleteMany({});
    await BookingModel.deleteMany({});
    await DailySlotModel.deleteMany({});
    await CustomerModel.deleteMany({});
    await mongoose.connection.db?.collection("rate_limits").deleteMany({});
    console.log("Removed the previous demo data.");
  }

  // Create indexes first so the seed respects the same unique rules as the app.
  await Promise.all(
    [CustomerModel, DailySlotModel, BookingModel, PaymentModel].map((m) =>
      m.init(),
    ),
  );
  await CustomerModel.insertMany(customers);
  await DailySlotModel.insertMany(dailySlots);
  await BookingModel.insertMany(bookings);
  await PaymentModel.insertMany(payments);
  console.log("Seed complete.");
}

main()
  .catch((error) => {
    console.error(
      `Error: ${error instanceof Error ? error.message : String(error)}`,
    );
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect().catch(() => {}));
