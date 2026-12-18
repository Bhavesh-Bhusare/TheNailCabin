import { Router } from "express";
import { z } from "zod";
import {
  addPaymentSchema,
  dateKeySchema,
  mobileSchema,
  nameSchema,
  ok,
  optionalEmailSchema,
  rescheduleSchema,
  timeKeySchema,
  updateStatusSchema,
  type LegacyDailySlots,
  type RescheduleInput,
} from "@nail-cabin/shared";
import { asyncHandler } from "../lib/asyncHandler.js";
import { AppError, captchaFailed } from "../lib/errors.js";
import { requireAdmin } from "../middlewares/auth.js";
import {
  availabilityLimiter,
  createBookingLimiter,
} from "../middlewares/rateLimit.js";
import { validateBody } from "../middlewares/validate.js";
import {
  assertBookableDate,
  loadAvailability,
} from "../services/availability.js";
import {
  getBooking,
  listBookings,
  todaysAppointments,
} from "../services/adminQueries.js";
import {
  changeStatus,
  createBooking,
  rescheduleBooking,
} from "../services/bookings.js";
import { verifyCaptcha } from "../services/captcha.js";
import { addPayment } from "../services/payments.js";
import { getSchedule } from "../services/schedule.js";

const router = Router();

/* --------------------------------------------------------------------------
 * Legacy public endpoints, kept so the booking form deployed before Phase 2
 * keeps working until the new site is live. Removed in Phase 3.
 * ------------------------------------------------------------------------ */

router.post(
  "/get-available-slots",
  availabilityLimiter,
  validateBody(
    z.object({ date: dateKeySchema, captchaToken: z.string().optional() }),
  ),
  asyncHandler(async (req, res) => {
    const { date, captchaToken } = req.body as {
      date: string;
      captchaToken?: string;
    };
    if (!(await verifyCaptcha(captchaToken, "fetch_slots")))
      throw captchaFailed();
    const schedule = await getSchedule();
    const now = new Date();
    let slots: LegacyDailySlots["slots"] = [];
    try {
      assertBookableDate(date, schedule, now);
      const day = await loadAvailability(date, schedule, now);
      // The old form sends `_id` back as slotId: use the start time.
      slots = day.slots.map((s) => ({
        _id: s.startTime,
        startTime: s.startTime,
        endTime: s.endTime,
        isAvailable: s.status === "available",
      }));
    } catch (error) {
      if (!(error instanceof AppError)) throw error;
    }
    const body: LegacyDailySlots = { _id: date, date, slots };
    res.send(ok(body));
  }),
);

router.post(
  "/create-booking",
  createBookingLimiter,
  validateBody(
    z.object({
      customerName: nameSchema,
      customerMobile: mobileSchema,
      customerEmail: optionalEmailSchema,
      date: dateKeySchema,
      slotId: timeKeySchema,
      captchaToken: z.string().optional(),
    }),
  ),
  asyncHandler(async (req, res) => {
    const b = req.body as {
      customerName: string;
      customerMobile: string;
      customerEmail?: string;
      date: string;
      slotId: string;
      captchaToken?: string;
    };
    if (!(await verifyCaptcha(b.captchaToken, "create_booking")))
      throw captchaFailed();
    const result = await createBooking(
      {
        date: b.date,
        startTime: b.slotId,
        name: b.customerName,
        mobile: b.customerMobile,
        email: b.customerEmail,
      },
      { source: "online" },
    );
    res.status(201).send(ok(result));
  }),
);

/* ------------------------------- Admin ------------------------------- */

router.get(
  "/getallbookings",
  requireAdmin,
  asyncHandler(async (_req, res) => res.send(ok(await listBookings()))),
);

router.get(
  "/getbooking/:bookingId",
  requireAdmin,
  asyncHandler(async (req, res) =>
    res.send(ok(await getBooking(String(req.params.bookingId)))),
  ),
);

router.get(
  "/get-today-booking",
  requireAdmin,
  asyncHandler(async (_req, res) => res.send(ok(await todaysAppointments()))),
);

router.post(
  "/add-payment",
  requireAdmin,
  validateBody(addPaymentSchema),
  asyncHandler(async (req, res) =>
    res.status(201).send(ok(await addPayment(req.body))),
  ),
);

router.post(
  "/update-status",
  requireAdmin,
  validateBody(updateStatusSchema),
  asyncHandler(async (req, res) => {
    const { bookingId, status } = req.body as z.infer<
      typeof updateStatusSchema
    >;
    const booking = await changeStatus(bookingId, status);
    res.send(
      ok({ bookingId: String(booking._id), status: booking.bookingStatus }),
    );
  }),
);

router.post(
  "/:bookingId/reschedule",
  requireAdmin,
  validateBody(rescheduleSchema),
  asyncHandler(async (req, res) => {
    const id = z
      .string()
      .regex(/^[a-f\d]{24}$/i, "Invalid booking id")
      .parse(req.params.bookingId);
    const booking = await rescheduleBooking(
      id,
      req.body as RescheduleInput,
      "admin",
    );
    res.send(ok(booking));
  }),
);

export default router;
