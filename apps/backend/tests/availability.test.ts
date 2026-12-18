// The slot engine is a pure function: every rule is checked without a database.
import { describe, expect, it } from "vitest";
import {
  DEFAULT_SCHEDULE,
  zonedDateTime,
  type Schedule,
} from "@nail-cabin/shared";
import {
  assertBookableDate,
  computeSlots,
} from "../src/services/availability.js";

const DATE = "2027-01-11"; // a Monday
const dayBefore = zonedDateTime("2027-01-10", "12:00"); // "now" for most tests

const run = (
  overrides: Partial<Parameters<typeof computeSlots>[0]> = {},
  schedule: Partial<Schedule> = {},
) =>
  computeSlots({
    date: DATE,
    schedule: { ...DEFAULT_SCHEDULE, ...schedule },
    blocked: [],
    held: [],
    now: dayBefore,
    ...overrides,
  });

describe("slot generation", () => {
  it("makes 12 hourly slots from 09:00 to 21:00", () => {
    const day = run();
    expect(day.closed).toBe(false);
    expect(day.slots).toHaveLength(12);
    expect(day.slots[0]).toEqual({
      startTime: "09:00",
      endTime: "10:00",
      status: "available",
    });
    expect(day.slots.at(-1)).toEqual({
      startTime: "20:00",
      endTime: "21:00",
      status: "available",
    });
  });

  it("returns a closed day for a closed weekday", () => {
    const weeklyHours = DEFAULT_SCHEDULE.weeklyHours.map((h) =>
      h.day === 1 ? { ...h, isOpen: false } : h,
    );
    expect(run({}, { weeklyHours })).toMatchObject({ closed: true, slots: [] });
  });

  it("adds the buffer between slots and never runs past closing", () => {
    const slots = run({}, { slotMinutes: 45, bufferMinutes: 15 }).slots;
    expect(slots.map((s) => s.startTime).slice(0, 3)).toEqual([
      "09:00",
      "10:00",
      "11:00",
    ]);
    expect(slots.at(-1)).toMatchObject({
      startTime: "20:00",
      endTime: "20:45",
    });
  });

  it("drops a last slot that would end after closing", () => {
    const slots = run({}, { slotMinutes: 90 }).slots;
    expect(slots.at(-1)).toMatchObject({
      startTime: "19:30",
      endTime: "21:00",
    });
    const odd = run({}, { slotMinutes: 50 }).slots;
    expect(odd.every((s) => s.endTime <= "21:00")).toBe(true);
  });
});

describe("lead time", () => {
  it("marks slots starting within the minimum notice as past", () => {
    const now = zonedDateTime(DATE, "10:30");
    const slots = run({ now }).slots;
    // 10:30 + 2 h = 12:30: 09:00..12:00 are too soon, 13:00 is the first bookable.
    expect(
      slots.filter((s) => s.status === "past").map((s) => s.startTime),
    ).toEqual(["09:00", "10:00", "11:00", "12:00"]);
    expect(slots.find((s) => s.startTime === "13:00")?.status).toBe(
      "available",
    );
  });
});

describe("blocked time and bookings", () => {
  it("closes a whole blocked day, with the reason", () => {
    expect(run({ blocked: [{ reason: "Diwali" }] })).toMatchObject({
      closed: true,
      reason: "Diwali",
      slots: [],
    });
  });

  it("blocks only the slots overlapping a blocked range", () => {
    const slots = run({ blocked: [{ start: "13:30", end: "15:00" }] }).slots;
    expect(
      slots.filter((s) => s.status === "blocked").map((s) => s.startTime),
    ).toEqual(["13:00", "14:00"]);
  });

  it("marks held slots booked, and respects capacity", () => {
    const held = [{ startTime: "10:00", endTime: "11:00" }];
    expect(
      run({ held }).slots.find((s) => s.startTime === "10:00")?.status,
    ).toBe("booked");
    expect(
      run({ held }, { capacityPerSlot: 2 }).slots.find(
        (s) => s.startTime === "10:00",
      )?.status,
    ).toBe("available");
  });

  it("counts a booking made under an older slot length by overlap", () => {
    const held = [{ startTime: "10:30", endTime: "11:30" }];
    const slots = run({ held }).slots;
    expect(slots.find((s) => s.startTime === "10:00")?.status).toBe("booked");
    expect(slots.find((s) => s.startTime === "11:00")?.status).toBe("booked");
  });
});

describe("bookable dates (IST)", () => {
  const schedule = DEFAULT_SCHEDULE;

  it("accepts today and the last day of the window; rejects yesterday and beyond", () => {
    const now = zonedDateTime("2027-01-10", "12:00");
    expect(() => assertBookableDate("2027-01-10", schedule, now)).not.toThrow();
    expect(() => assertBookableDate("2027-03-11", schedule, now)).not.toThrow(); // +60
    expect(() => assertBookableDate("2027-03-12", schedule, now)).toThrow(
      /60 days/,
    );
    expect(() => assertBookableDate("2027-01-09", schedule, now)).toThrow(
      /passed/,
    );
  });

  it("uses the IST date at 00:01 IST (still the previous day in UTC)", () => {
    const now = zonedDateTime("2027-01-11", "00:01"); // 2027-01-10T18:31Z
    expect(() => assertBookableDate("2027-01-10", schedule, now)).toThrow(
      /passed/,
    );
    expect(() => assertBookableDate("2027-01-11", schedule, now)).not.toThrow();
  });

  it("at 05:00 IST (still the previous day in UTC) uses the IST date", () => {
    const now = zonedDateTime("2027-01-11", "05:00"); // 2027-01-10T23:30Z
    expect(now.toISOString().slice(0, 10)).toBe("2027-01-10");
    expect(() => assertBookableDate("2027-01-10", schedule, now)).toThrow(
      /passed/,
    );
    // Today's 09:00 slot is 4 h away: bookable.
    const day = computeSlots({
      date: "2027-01-11",
      schedule,
      blocked: [],
      held: [],
      now,
    });
    expect(day.slots[0]).toMatchObject({
      startTime: "09:00",
      status: "available",
    });
  });

  it("at 23:59 IST today is still bookable", () => {
    const now = zonedDateTime("2027-01-10", "23:59");
    expect(() => assertBookableDate("2027-01-10", schedule, now)).not.toThrow();
  });
});
