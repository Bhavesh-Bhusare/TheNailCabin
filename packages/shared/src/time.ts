// Calendar and clock helpers. Dates travel as "YYYY-MM-DD" strings (a calendar
// day in the studio's time zone) and times as "HH:mm". Never parse a date-only
// string with `new Date("YYYY-MM-DD")`: that is midnight UTC, the wrong day in IST.
import { formatInTimeZone, fromZonedTime } from "date-fns-tz";
import { TIMEZONE } from "./constants.js";

/** "YYYY-MM-DD" of an instant in the given time zone. */
export function toDateKey(
  instant: Date | number,
  timeZone: string = TIMEZONE,
): string {
  return formatInTimeZone(instant, timeZone, "yyyy-MM-dd");
}

/** Today's "YYYY-MM-DD" in the given time zone (IST by default). */
export function todayIST(
  now: Date | number = Date.now(),
  timeZone: string = TIMEZONE,
): string {
  return toDateKey(now, timeZone);
}

/** "HH:mm" of an instant in the given time zone. */
export function toTimeKey(
  instant: Date | number,
  timeZone: string = TIMEZONE,
): string {
  return formatInTimeZone(instant, timeZone, "HH:mm");
}

/** The UTC instant of a wall-clock date + time in the given time zone. */
export function zonedDateTime(
  dateKey: string,
  time: string,
  timeZone: string = TIMEZONE,
): Date {
  return fromZonedTime(`${dateKey}T${time}:00`, timeZone);
}

/** [start, end) of a calendar day in the given time zone, as UTC instants. */
export function dayRange(
  dateKey: string,
  timeZone: string = TIMEZONE,
): { start: Date; end: Date } {
  return {
    start: zonedDateTime(dateKey, "00:00", timeZone),
    end: zonedDateTime(addDays(dateKey, 1), "00:00", timeZone),
  };
}

function parseDateKey(dateKey: string): Date {
  const [y, m, d] = dateKey.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

/** Calendar arithmetic on "YYYY-MM-DD" (no time zone involved). */
export function addDays(dateKey: string, days: number): string {
  const date = parseDateKey(dateKey);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** Whole days from `from` to `to` (negative if `to` is earlier). */
export function daysBetween(from: string, to: string): number {
  return Math.round(
    (parseDateKey(to).getTime() - parseDateKey(from).getTime()) / 86_400_000,
  );
}

/** 0 = Sunday ... 6 = Saturday. */
export function weekdayOf(dateKey: string): number {
  return parseDateKey(dateKey).getUTCDay();
}

/** True for a real calendar date in "YYYY-MM-DD" form (rejects 2026-02-30). */
export function isValidDateKey(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  return parseDateKey(value).toISOString().slice(0, 10) === value;
}

/** "HH:mm" → minutes after midnight. */
export function toMinutes(time: string): number {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
}

/** Minutes after midnight → "HH:mm". */
export function fromMinutes(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

/** "14:30" → "2:30 PM" */
export function formatTime12h(time: string): string {
  const [h, m] = time.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}
