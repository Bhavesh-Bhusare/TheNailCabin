import {
  daysBetween,
  ERROR_CODES,
  fromMinutes,
  todayIST,
  toMinutes,
  weekdayOf,
  zonedDateTime,
  type Availability,
  type AvailabilitySlot,
  type Schedule,
} from "@nail-cabin/shared";
import mongoose, { type Types } from "mongoose";
import { badRequest } from "../lib/errors.js";
import { BlockedTimeModel } from "../models/BlockedTime.js";
import { BookingModel } from "../models/Booking.js";

export interface BlockedRange {
  start?: string | null;
  end?: string | null;
  reason?: string | null;
}
export interface HeldSlot {
  startTime: string;
  endTime: string;
}

/**
 * Throws 400 DATE_OUT_OF_RANGE unless `date` is between today and today +
 * horizonDays (studio time zone).
 */
export function assertBookableDate(
  date: string,
  schedule: Schedule,
  now: Date,
): void {
  const offset = daysBetween(todayIST(now, schedule.timezone), date);
  if (offset < 0)
    throw badRequest(
      "That date has already passed.",
      ERROR_CODES.DATE_OUT_OF_RANGE,
    );
  if (offset > schedule.horizonDays)
    throw badRequest(
      `Bookings open ${schedule.horizonDays} days ahead. Please pick an earlier date.`,
      ERROR_CODES.DATE_OUT_OF_RANGE,
    );
}

const overlaps = (aStart: number, aEnd: number, bStart: number, bEnd: number) =>
  aStart < bEnd && bStart < aEnd;

/**
 * The slots of one day, computed from the schedule. Pure: no database access,
 * so every rule is unit-tested directly.
 */
export function computeSlots(input: {
  date: string;
  schedule: Schedule;
  blocked: BlockedRange[];
  held: HeldSlot[];
  now: Date;
}): Availability {
  const { date, schedule, blocked, held, now } = input;
  const base = { date, timezone: schedule.timezone };

  const hours = schedule.weeklyHours.find((h) => h.day === weekdayOf(date));
  if (!hours?.isOpen)
    return { ...base, closed: true, reason: "Closed on this day", slots: [] };

  const wholeDay = blocked.find((b) => !b.start || !b.end);
  if (wholeDay)
    return {
      ...base,
      closed: true,
      reason: wholeDay.reason || "Closed on this day",
      slots: [],
    };

  const open = toMinutes(hours.open);
  const close = toMinutes(hours.close);
  const step = schedule.slotMinutes + schedule.bufferMinutes;
  const earliestStart = now.getTime() + schedule.leadTimeMinutes * 60_000;

  const slots: AvailabilitySlot[] = [];
  // The last slot must end by closing time.
  for (let start = open; start + schedule.slotMinutes <= close; start += step) {
    const end = start + schedule.slotMinutes;
    const startTime = fromMinutes(start);
    const endTime = fromMinutes(end);

    let status: AvailabilitySlot["status"] = "available";
    if (
      zonedDateTime(date, startTime, schedule.timezone).getTime() <
      earliestStart
    )
      status = "past";
    else if (
      blocked.some((b) =>
        overlaps(start, end, toMinutes(b.start!), toMinutes(b.end!)),
      )
    )
      status = "blocked";
    else {
      const taken = held.filter((h) =>
        overlaps(start, end, toMinutes(h.startTime), toMinutes(h.endTime)),
      ).length;
      if (taken >= schedule.capacityPerSlot) status = "booked";
    }
    slots.push({ startTime, endTime, status });
  }

  return { ...base, closed: false, slots };
}

/** Reads blocked times and active bookings for a day and computes its slots. Never writes. */
export async function loadAvailability(
  date: string,
  schedule: Schedule,
  now: Date,
  options: { excludeBookingId?: Types.ObjectId | string } = {},
): Promise<Availability> {
  const [blocked, held] = await Promise.all([
    BlockedTimeModel.find({ date }).select("start end reason").lean(),
    BookingModel.find({
      bookingDate: date,
      holdsSlot: true,
      ...(options.excludeBookingId
        ? { _id: mongoose.trusted({ $ne: options.excludeBookingId }) }
        : {}),
    })
      .select("startTime endTime")
      .lean(),
  ]);
  return computeSlots({ date, schedule, blocked, held, now });
}
