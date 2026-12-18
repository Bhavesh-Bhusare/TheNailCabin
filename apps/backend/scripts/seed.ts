// Fill a LOCAL database with realistic demo data.
//
//   npm run seed              add data (refuses if bookings already exist)
//   npm run seed -- --reset   wipe the demo collections first, then add data
//   npm run seed -- --dry-run show what would be written, write nothing
//
// Creates the schedule settings, 6 services, 30 customers, ~120 bookings across
// the past 30 and next 14 days (IST) and payments for completed bookings. The
// data is the same on every run (fixed random seed). Admin accounts are kept.
//
// It refuses to run unless MONGO_URI points at this machine: it can never
// touch production.
import "dotenv/config";
import mongoose from "mongoose";
import {
  addDays,
  DEFAULT_SCHEDULE,
  fromMinutes,
  todayIST,
  toMinutes,
  weekdayOf,
  zonedDateTime,
  type BookingStatus,
  type PaymentMode,
} from "@nail-cabin/shared";
import { BlockedTimeModel } from "../src/models/BlockedTime.js";
import { BookingModel } from "../src/models/Booking.js";
import { CustomerModel } from "../src/models/Customer.js";
import { PaymentModel } from "../src/models/Payment.js";
import { ScheduleSettingsModel } from "../src/models/ScheduleSettings.js";
import { ServiceModel } from "../src/models/Service.js";
import { newManageToken, newReference } from "../src/services/tokens.js";
import { databaseHost, isLocalDatabase } from "./lib/db-target.js";

const args = new Set(process.argv.slice(2));
const RESET = args.has("--reset");
const DRY_RUN = args.has("--dry-run");

const PAST_DAYS = 30;
const FUTURE_DAYS = 14;
const CUSTOMER_COUNT = 30;
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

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
const SERVICES = [
  {
    name: "Gel Polish",
    description:
      "Long-lasting, chip-resistant gel polish in a variety of colours",
    priceFrom: 499,
    priceTo: 799,
  },
  {
    name: "Nail Extensions",
    description: "Gel and acrylic extensions for beautiful, long-lasting nails",
    priceFrom: 1299,
    priceTo: 1999,
  },
  {
    name: "Creative Nail Art",
    description: "Custom designs, patterns and artistic details",
    priceFrom: 799,
    priceTo: 1499,
  },
  {
    name: "Manicure & Pedicure",
    description: "Complete hand and foot care",
    priceFrom: 699,
    priceTo: 999,
  },
  {
    name: "Nail Treatments",
    description: "Nourishing treatments for stronger, healthier nails",
    priceFrom: 399,
    priceTo: 599,
  },
  {
    name: "Bridal Nails",
    description: "A full bridal set, designed with you",
    priceFrom: 2499,
    priceTo: 3999,
  },
];
const NOTES = [
  "French tips",
  "Bring reference photo",
  "Allergic to acetone",
  null,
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

  const now = Date.now();
  const services = SERVICES.map((s, i) => ({
    _id: new mongoose.Types.ObjectId(),
    ...s,
    isActive: true,
    sortOrder: i,
  }));

  /* customers */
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
      createdTimestamp: now - (PAST_DAYS + int(5, 120)) * DAY,
    };
  });
  // A few regulars get most bookings, like a real studio.
  const customerWeights: [(typeof customers)[number], number][] = customers.map(
    (c, i) => [c, i < 8 ? 4 : 1],
  );
  const upcomingPerCustomer = new Map<string, number>();

  /* bookings + payments over the past 30 and next 14 days */
  const schedule = DEFAULT_SCHEDULE;
  const today = todayIST(now);
  const bookings = [];
  const payments = [];

  for (let offset = -PAST_DAYS; offset < FUTURE_DAYS; offset++) {
    const date = addDays(today, offset);
    const hours = schedule.weeklyHours.find((h) => h.day === weekdayOf(date))!;
    const starts: string[] = [];
    for (
      let m = toMinutes(hours.open);
      m + schedule.slotMinutes <= toMinutes(hours.close);
      m += schedule.slotMinutes
    )
      starts.push(fromMinutes(m));

    const weekend = [0, 6].includes(weekdayOf(date));
    const isPast = offset < 0;
    const count = isPast
      ? int(weekend ? 3 : 2, weekend ? 6 : 4)
      : int(1, weekend ? 4 : 3);

    for (const startTime of shuffle([...starts]).slice(0, count)) {
      const startsAt = zonedDateTime(date, startTime);
      if (
        !isPast &&
        startsAt.getTime() < now + schedule.leadTimeMinutes * 60_000
      )
        continue;

      let customer = weighted(customerWeights);
      const status: BookingStatus = isPast
        ? weighted<BookingStatus>([
            ["completed", 78],
            ["cancelled", 12],
            ["no_show", 4],
            ["confirmed", 6],
          ])
        : weighted<BookingStatus>([
            ["confirmed", 90],
            ["cancelled", 10],
          ]);
      if (!isPast && status === "confirmed") {
        // Respect the 2-upcoming-bookings rule.
        while (
          (upcomingPerCustomer.get(String(customer._id)) ?? 0) >=
          schedule.maxActiveBookingsPerMobile
        )
          customer = weighted(customerWeights);
        upcomingPerCustomer.set(
          String(customer._id),
          (upcomingPerCustomer.get(String(customer._id)) ?? 0) + 1,
        );
      }

      const createdTimestamp = Math.min(
        now,
        startsAt.getTime() - int(1, 10) * DAY,
      );
      const service = pick(services);
      const booking = {
        _id: new mongoose.Types.ObjectId(),
        reference: newReference(),
        customerId: customer._id,
        serviceId: service._id,
        bookingDate: date,
        startTime,
        endTime: fromMinutes(toMinutes(startTime) + schedule.slotMinutes),
        startsAt,
        seat: 1,
        bookingStatus: status,
        holdsSlot: status !== "cancelled",
        manageTokenHash: newManageToken().hash,
        source: random() < 0.85 ? "online" : "admin",
        notes: pick(NOTES),
        cancelledBy:
          status === "cancelled" ? pick(["customer", "admin"] as const) : null,
        isDeleted: false,
        createdTimestamp,
        updatedTimestamp:
          status === "confirmed"
            ? null
            : Math.min(now, startsAt.getTime() + HOUR),
        cancelledTimestamp:
          status === "cancelled"
            ? Math.min(now, startsAt.getTime() - DAY / 2)
            : null,
      };
      bookings.push(booking);

      if (status === "completed") {
        const price =
          int(service.priceFrom / 100, service.priceTo / 100) * 100 - 1;
        const split = random() < 0.2; // some pay an advance + balance
        const parts = split
          ? [Math.round(price / 2), price - Math.round(price / 2)]
          : [price];
        for (const amount of parts) {
          payments.push({
            bookingId: booking._id,
            amount,
            paymentMode: weighted<PaymentMode>([
              ["upi", 60],
              ["cash", 30],
              ["card", 10],
            ]),
            paymentStatus: "completed" as const,
            createdTimestamp: startsAt.getTime() + HOUR,
          });
        }
      }
    }
  }

  // A holiday next week, to show blocked days.
  const blocked = [{ date: addDays(today, 9), reason: "Studio holiday" }];

  const byStatus = bookings.reduce<Record<string, number>>((acc, b) => {
    acc[b.bookingStatus] = (acc[b.bookingStatus] ?? 0) + 1;
    return acc;
  }, {});
  const revenue = payments.reduce((sum, p) => sum + p.amount, 0);
  console.log(
    [
      `settings:   09:00-21:00 every day, 60 min slots`,
      `services:   ${services.length}`,
      `customers:  ${customers.length}`,
      `bookings:   ${bookings.length} ${JSON.stringify(byStatus)} (${addDays(today, -PAST_DAYS)} .. ${addDays(today, FUTURE_DAYS - 1)})`,
      `payments:   ${payments.length} (₹${revenue.toLocaleString("en-IN")})`,
      `blocked:    ${blocked[0].date} (whole day)`,
    ].join("\n"),
  );

  if (DRY_RUN) return;

  if (RESET) {
    await Promise.all([
      PaymentModel.deleteMany({}),
      BookingModel.deleteMany({}),
      CustomerModel.deleteMany({}),
      ServiceModel.deleteMany({}),
      BlockedTimeModel.deleteMany({}),
      ScheduleSettingsModel.deleteMany({}),
    ]);
    const db = mongoose.connection.db!;
    await db.collection("rate_limits").deleteMany({});
    if (await db.listCollections({ name: "dailyslots" }).hasNext())
      await db.dropCollection("dailyslots");
    console.log("Removed the previous demo data.");
  }

  // Create indexes first so the seed respects the same unique rules as the app.
  await Promise.all(
    [
      CustomerModel,
      BookingModel,
      PaymentModel,
      ServiceModel,
      BlockedTimeModel,
      ScheduleSettingsModel,
    ].map((m) => m.init()),
  );
  await ScheduleSettingsModel.create({ updatedBy: "seed" });
  await ServiceModel.insertMany(services);
  await CustomerModel.insertMany(customers);
  await BookingModel.insertMany(bookings);
  await PaymentModel.insertMany(payments);
  await BlockedTimeModel.insertMany(
    blocked.map((b) => ({ ...b, createdBy: "seed" })),
  );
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
