import mongoose, { type Types } from "mongoose";
import {
  ERROR_CODES,
  zonedDateTime,
  type BookingStatus,
  type CancelledBy,
  type CreateBookingResult,
  type ManageBookingView,
  type Schedule,
} from "@nail-cabin/shared";
import {
  AppError,
  badRequest,
  conflict,
  isDuplicateKey,
  notFound,
} from "../lib/errors.js";
import { BookingModel, SLOT_INDEX } from "../models/Booking.js";
import { CustomerModel } from "../models/Customer.js";
import { PaymentModel } from "../models/Payment.js";
import { ServiceModel } from "../models/Service.js";
import { assertBookableDate, loadAvailability } from "./availability.js";
import { getSchedule } from "./schedule.js";
import { hashToken, newManageToken, newReference } from "./tokens.js";

const SLOT_TAKEN_MESSAGE =
  "Sorry, this slot was just booked. Please pick another.";
const NO_SHOW_UNDO_MS = 24 * 60 * 60 * 1000;

/* ---------------------------------- helpers --------------------------------- */

/**
 * Checks that a slot can be booked right now and returns its end time and the
 * seat to use. The unique index stays the real guarantee; this gives clear
 * messages for the normal cases.
 */
async function checkSlot(
  date: string,
  startTime: string,
  schedule: Schedule,
  now: Date,
  excludeBookingId?: Types.ObjectId,
): Promise<{ endTime: string; seat: number }> {
  assertBookableDate(date, schedule, now);
  const day = await loadAvailability(date, schedule, now, { excludeBookingId });
  if (day.closed)
    throw badRequest(
      `${day.reason ?? "Closed"}. Please pick another date.`,
      ERROR_CODES.SLOT_UNAVAILABLE,
    );

  const slot = day.slots.find((s) => s.startTime === startTime);
  if (!slot)
    throw badRequest(
      "That time isn't offered on this day.",
      ERROR_CODES.SLOT_UNAVAILABLE,
    );
  if (slot.status === "past")
    throw badRequest(
      "That time is too soon or has passed. Please pick a later slot.",
      ERROR_CODES.SLOT_UNAVAILABLE,
    );
  if (slot.status === "blocked")
    throw badRequest(
      "That time is not available.",
      ERROR_CODES.SLOT_UNAVAILABLE,
    );
  if (slot.status === "booked")
    throw conflict(SLOT_TAKEN_MESSAGE, ERROR_CODES.SLOT_TAKEN);

  // First seat not held by another active booking at this time.
  const used = await BookingModel.find({
    bookingDate: date,
    startTime,
    holdsSlot: true,
    ...(excludeBookingId
      ? { _id: mongoose.trusted({ $ne: excludeBookingId }) }
      : {}),
  })
    .select("seat")
    .lean();
  const taken = new Set(used.map((b) => b.seat ?? 1));
  let seat = 1;
  while (taken.has(seat)) seat++;
  if (seat > schedule.capacityPerSlot)
    throw conflict(SLOT_TAKEN_MESSAGE, ERROR_CODES.SLOT_TAKEN);
  return { endTime: slot.endTime, seat };
}

function changeDeadline(startsAt: Date, schedule: Schedule): Date {
  return new Date(startsAt.getTime() - schedule.cancelCutoffMinutes * 60_000);
}

function manageUrl(token: string): string {
  const base = (process.env.PUBLIC_SITE_URL || "http://localhost:3000").replace(
    /\/+$/,
    "",
  );
  return `${base}/booking/manage?token=${encodeURIComponent(token)}`;
}

/* ---------------------------------- create ---------------------------------- */

export interface NewBooking {
  date: string;
  startTime: string;
  name: string;
  mobile: string;
  email?: string;
  serviceId?: string;
  notes?: string;
}

export async function createBooking(
  input: NewBooking,
  options: { source?: "online" | "admin"; now?: Date } = {},
): Promise<CreateBookingResult> {
  const schedule = await getSchedule();
  const now = options.now ?? new Date();

  if (
    input.serviceId &&
    !(await ServiceModel.exists({ _id: input.serviceId, isActive: true }))
  )
    throw badRequest("That service is not available.");

  // A lost race on the seat index, or (very rarely) a duplicate reference,
  // is retried with fresh data; the last attempt reports the slot as taken.
  for (let attempt = 1; ; attempt++) {
    const { endTime, seat } = await checkSlot(
      input.date,
      input.startTime,
      schedule,
      now,
    );
    const startsAt = zonedDateTime(
      input.date,
      input.startTime,
      schedule.timezone,
    );
    const reference = newReference();
    const manage = newManageToken();

    const session = await mongoose.startSession();
    try {
      const bookingId = await session.withTransaction(async () => {
        const ts = Date.now();
        const customer = await CustomerModel.findOneAndUpdate(
          { customerMobile: input.mobile },
          {
            $set: {
              customerName: input.name,
              ...(input.email ? { customerEmail: input.email } : {}),
              isDeleted: false,
              updatedTimestamp: ts,
            },
            $setOnInsert: { createdTimestamp: ts },
          },
          { upsert: true, returnDocument: "after", session },
        );

        const active = await BookingModel.countDocuments({
          customerId: customer._id,
          bookingStatus: "confirmed",
          holdsSlot: true,
          // Operators built by our own code are marked trusted (sanitizeFilter is on).
          startsAt: mongoose.trusted({ $gt: now }),
        }).session(session);
        if (active >= schedule.maxActiveBookingsPerMobile)
          throw conflict(
            `You already have ${active} upcoming bookings. Please cancel one or call us to book more.`,
            ERROR_CODES.BOOKING_LIMIT,
          );

        const [booking] = await BookingModel.create(
          [
            {
              reference,
              customerId: customer._id,
              serviceId: input.serviceId ?? null,
              bookingDate: input.date,
              startTime: input.startTime,
              endTime,
              startsAt,
              seat,
              bookingStatus: "confirmed",
              holdsSlot: true,
              manageTokenHash: manage.hash,
              source: options.source ?? "online",
              notes: input.notes ?? null,
              createdTimestamp: ts,
            },
          ],
          { session },
        );
        return booking._id;
      });

      return {
        bookingId: String(bookingId),
        reference,
        manageUrl: manageUrl(manage.token),
        date: input.date,
        startTime: input.startTime,
        endTime,
      };
    } catch (error) {
      if (error instanceof AppError) throw error;
      const retryable =
        isDuplicateKey(error, SLOT_INDEX) ||
        isDuplicateKey(error, "reference_unique");
      if (retryable && attempt < Math.max(schedule.capacityPerSlot, 1) + 2)
        continue;
      if (isDuplicateKey(error, SLOT_INDEX))
        throw conflict(SLOT_TAKEN_MESSAGE, ERROR_CODES.SLOT_TAKEN);
      throw error;
    } finally {
      await session.endSession();
    }
  }
}

/* ------------------------------ status changes ------------------------------ */

type BookingDoc = InstanceType<typeof BookingModel>;

async function loadBooking(
  bookingId: string | Types.ObjectId,
): Promise<BookingDoc> {
  const booking = await BookingModel.findById(bookingId);
  if (!booking) throw notFound("Booking not found");
  return booking;
}

function startOf(booking: BookingDoc, schedule: Schedule): Date {
  return (
    booking.startsAt ??
    zonedDateTime(booking.bookingDate, booking.startTime, schedule.timezone)
  );
}

export async function cancelBooking(
  bookingId: string | Types.ObjectId,
  by: CancelledBy,
  now: Date = new Date(),
): Promise<BookingDoc> {
  const schedule = await getSchedule();
  const booking = await loadBooking(bookingId);
  if (booking.bookingStatus !== "confirmed")
    throw conflict(
      `This booking is already ${booking.bookingStatus.replace("_", "-")}.`,
      ERROR_CODES.INVALID_STATUS_CHANGE,
    );
  if (
    by === "customer" &&
    now > changeDeadline(startOf(booking, schedule), schedule)
  )
    throw conflict(
      "It's too late to cancel online. Please call the studio.",
      ERROR_CODES.CANCEL_CUTOFF_PASSED,
    );

  const ts = now.getTime();
  booking.bookingStatus = "cancelled";
  booking.holdsSlot = false; // frees the slot immediately
  booking.cancelledBy = by;
  booking.cancelledTimestamp = ts;
  booking.updatedTimestamp = ts;
  await booking.save();
  return booking;
}

export async function rescheduleBooking(
  bookingId: string | Types.ObjectId,
  target: { date: string; startTime: string },
  by: CancelledBy,
  now: Date = new Date(),
): Promise<BookingDoc> {
  const schedule = await getSchedule();
  const booking = await loadBooking(bookingId);
  if (booking.bookingStatus !== "confirmed")
    throw conflict(
      `Only confirmed bookings can be moved.`,
      ERROR_CODES.INVALID_STATUS_CHANGE,
    );
  if (
    by === "customer" &&
    now > changeDeadline(startOf(booking, schedule), schedule)
  )
    throw conflict(
      "It's too late to reschedule online. Please call the studio.",
      ERROR_CODES.CANCEL_CUTOFF_PASSED,
    );
  if (
    booking.bookingDate === target.date &&
    booking.startTime === target.startTime
  )
    throw badRequest("The booking is already at that time.");

  const { endTime, seat } = await checkSlot(
    target.date,
    target.startTime,
    schedule,
    now,
    booking._id,
  );
  try {
    // A single-document update is atomic; the unique index rejects a slot
    // someone else took in the meantime.
    const updated = await BookingModel.findOneAndUpdate(
      { _id: booking._id, bookingStatus: "confirmed" },
      {
        $set: {
          bookingDate: target.date,
          startTime: target.startTime,
          endTime,
          seat,
          startsAt: zonedDateTime(
            target.date,
            target.startTime,
            schedule.timezone,
          ),
          rescheduledFrom: {
            bookingDate: booking.bookingDate,
            startTime: booking.startTime,
          },
          reminderSentAt: null,
          updatedTimestamp: now.getTime(),
        },
      },
      { returnDocument: "after" },
    );
    if (!updated)
      throw conflict(
        "This booking changed meanwhile. Please reload.",
        ERROR_CODES.INVALID_STATUS_CHANGE,
      );
    return updated;
  } catch (error) {
    if (isDuplicateKey(error, SLOT_INDEX))
      throw conflict(SLOT_TAKEN_MESSAGE, ERROR_CODES.SLOT_TAKEN);
    throw error;
  }
}

/**
 * Admin status changes. confirmed → completed | cancelled | no_show; the
 * others are final, except that a no-show can be undone within 24 hours.
 */
export async function changeStatus(
  bookingId: string,
  status: BookingStatus,
  now: Date = new Date(),
): Promise<BookingDoc> {
  if (status === "cancelled") return cancelBooking(bookingId, "admin", now);

  const schedule = await getSchedule();
  const booking = await loadBooking(bookingId);
  const from = booking.bookingStatus;
  const invalid = () =>
    conflict(
      `A ${from.replace("_", "-")} booking can't be marked ${status.replace("_", "-")}.`,
      ERROR_CODES.INVALID_STATUS_CHANGE,
    );

  if (status === from)
    throw conflict(
      `Booking already ${from.replace("_", "-")}`,
      ERROR_CODES.INVALID_STATUS_CHANGE,
    );

  if (status === "completed") {
    if (from !== "confirmed") throw invalid();
    const paid = await PaymentModel.exists({
      bookingId: booking._id,
      paymentStatus: "completed",
    });
    if (!paid)
      throw badRequest(
        "Cannot complete booking without completed payment",
        ERROR_CODES.PAYMENT_REQUIRED,
      );
  } else if (status === "no_show") {
    if (from !== "confirmed") throw invalid();
    if (startOf(booking, schedule) > now)
      throw badRequest("A booking can only be a no-show after it has started.");
  } else if (status === "confirmed") {
    // Undo a no-show.
    if (from !== "no_show") throw invalid();
    if (now.getTime() - (booking.updatedTimestamp ?? 0) > NO_SHOW_UNDO_MS)
      throw conflict(
        "A no-show can only be undone within 24 hours.",
        ERROR_CODES.INVALID_STATUS_CHANGE,
      );
  }

  booking.bookingStatus = status;
  booking.updatedTimestamp = now.getTime();
  await booking.save();
  return booking;
}

/* ------------------------------ customer link ------------------------------- */

export async function findByManageToken(token: string): Promise<BookingDoc> {
  const booking = await BookingModel.findOne({
    manageTokenHash: hashToken(token),
  });
  if (!booking)
    throw notFound(
      "This link is not valid. Please check the link in your confirmation.",
    );
  return booking;
}

export async function manageView(
  booking: BookingDoc,
  now: Date = new Date(),
): Promise<ManageBookingView> {
  const schedule = await getSchedule();
  const customer = await CustomerModel.findById(booking.customerId)
    .select("customerName")
    .lean();
  const deadline = changeDeadline(startOf(booking, schedule), schedule);
  const changeable = booking.bookingStatus === "confirmed" && now <= deadline;
  return {
    reference: booking.reference ?? "",
    date: booking.bookingDate,
    startTime: booking.startTime,
    endTime: booking.endTime,
    status: booking.bookingStatus,
    customerName: customer?.customerName ?? "",
    canCancel: changeable,
    canReschedule: changeable,
    changeDeadline: deadline.toISOString(),
  };
}
