import { Router } from "express";
import { z } from "zod";
import {
  availabilityQuerySchema,
  createBookingSchema,
  ok,
  rescheduleSchema,
  type CreateBookingInput,
  type RescheduleInput,
} from "@nail-cabin/shared";
import { asyncHandler } from "../lib/asyncHandler.js";
import { captchaFailed } from "../lib/errors.js";
import {
  availabilityLimiter,
  createBookingLimiter,
} from "../middlewares/rateLimit.js";
import { validateBody, validateQuery } from "../middlewares/validate.js";
import { ServiceModel } from "../models/Service.js";
import {
  assertBookableDate,
  loadAvailability,
} from "../services/availability.js";
import {
  cancelBooking,
  createBooking,
  findByManageToken,
  manageView,
  rescheduleBooking,
} from "../services/bookings.js";
import { verifyCaptcha } from "../services/captcha.js";
import { getSchedule } from "../services/schedule.js";

const router = Router();
const tokenParam = z.string().min(16).max(128);

/** Slots of one day with their status. Read-only: never writes to the database. */
router.get(
  "/availability",
  availabilityLimiter,
  validateQuery(availabilityQuerySchema),
  asyncHandler(async (_req, res) => {
    const { date } = res.locals.query as { date: string };
    const schedule = await getSchedule();
    const now = new Date();
    assertBookableDate(date, schedule, now);
    res.send(ok(await loadAvailability(date, schedule, now)));
  }),
);

router.get(
  "/services",
  availabilityLimiter,
  asyncHandler(async (_req, res) => {
    const services = await ServiceModel.find({ isActive: true })
      .sort({ sortOrder: 1, name: 1 })
      .select("name description priceFrom priceTo imageUrl")
      .lean();
    res.send(ok(services));
  }),
);

router.post(
  "/bookings",
  createBookingLimiter,
  validateBody(createBookingSchema),
  asyncHandler(async (req, res) => {
    const { captchaToken, ...input } = req.body as CreateBookingInput;
    if (!(await verifyCaptcha(captchaToken, "create_booking")))
      throw captchaFailed();
    res.status(201).send(ok(await createBooking(input, { source: "online" })));
  }),
);

/* Customer's manage link: /booking/manage?token=... on the public site. */

router.get(
  "/bookings/manage/:token",
  availabilityLimiter,
  asyncHandler(async (req, res) => {
    const token = tokenParam.parse(req.params.token);
    res.send(ok(await manageView(await findByManageToken(token))));
  }),
);

router.post(
  "/bookings/manage/:token/cancel",
  createBookingLimiter,
  asyncHandler(async (req, res) => {
    const booking = await findByManageToken(tokenParam.parse(req.params.token));
    res.send(
      ok(await manageView(await cancelBooking(booking._id, "customer"))),
    );
  }),
);

router.post(
  "/bookings/manage/:token/reschedule",
  createBookingLimiter,
  validateBody(rescheduleSchema),
  asyncHandler(async (req, res) => {
    const booking = await findByManageToken(tokenParam.parse(req.params.token));
    const updated = await rescheduleBooking(
      booking._id,
      req.body as RescheduleInput,
      "customer",
    );
    res.send(ok(await manageView(updated)));
  }),
);

export default router;
