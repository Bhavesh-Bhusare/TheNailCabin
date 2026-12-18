import { describe, expect, it } from "vitest";
import {
  addDays,
  dayRange,
  daysBetween,
  formatTime12h,
  fromMinutes,
  isValidDateKey,
  toMinutes,
  todayIST,
  toTimeKey,
  weekdayOf,
  zonedDateTime,
} from "./time.js";

describe("IST calendar boundaries", () => {
  it("23:59 IST is still the same day", () => {
    expect(todayIST(new Date("2026-12-18T18:29:00Z"))).toBe("2026-12-18");
  });
  it("00:01 IST is the next day, while UTC is still the previous one", () => {
    expect(todayIST(new Date("2026-12-18T18:31:00Z"))).toBe("2026-12-19");
  });
  it("05:00 IST is the previous evening in UTC", () => {
    const instant = zonedDateTime("2026-12-19", "05:00");
    expect(instant.toISOString()).toBe("2026-12-18T23:30:00.000Z");
    expect(todayIST(instant)).toBe("2026-12-19");
    expect(toTimeKey(instant)).toBe("05:00");
  });
  it("dayRange covers exactly 24 hours of the IST day", () => {
    const { start, end } = dayRange("2026-12-19");
    expect(start.toISOString()).toBe("2026-12-18T18:30:00.000Z");
    expect(end.toISOString()).toBe("2026-12-19T18:30:00.000Z");
  });
});

describe("calendar arithmetic", () => {
  it("adds days across months and leap years", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });
  it("counts days between dates", () => {
    expect(daysBetween("2026-12-18", "2027-02-16")).toBe(60);
    expect(daysBetween("2026-12-18", "2026-12-17")).toBe(-1);
  });
  it("knows the weekday", () => {
    expect(weekdayOf("2026-12-20")).toBe(0); // Sunday
    expect(weekdayOf("2026-12-19")).toBe(6); // Saturday
  });
  it.each([
    ["2026-02-28", true],
    ["2026-02-30", false],
    ["2026-13-01", false],
    ["26-12-01", false],
  ])("isValidDateKey(%s) = %s", (value, expected) => {
    expect(isValidDateKey(value)).toBe(expected);
  });
});

describe("clock helpers", () => {
  it("converts HH:mm to minutes and back", () => {
    expect(toMinutes("09:30")).toBe(570);
    expect(fromMinutes(570)).toBe("09:30");
    expect(fromMinutes(21 * 60)).toBe("21:00");
  });
  it("formats 12-hour times", () => {
    expect(formatTime12h("00:15")).toBe("12:15 AM");
    expect(formatTime12h("12:00")).toBe("12:00 PM");
    expect(formatTime12h("21:00")).toBe("9:00 PM");
  });
});
