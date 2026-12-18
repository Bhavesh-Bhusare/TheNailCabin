import express from "express";
import { getAvailableSlots } from "../controllers/slot.controller.js";
import {
  createBooking,
  getAllBookings,
  getBookingById,
  getTodayAppointments,
  updateBookingStatus,
} from "../controllers/booking.controller.js";
import validate from "../middlewares/validate.middleware.js";
import {
  getAvailableSlotsSchema,
  createBookingSchema,
} from "../validators/validation.js";
import { requireAdmin } from "../middlewares/adminAuth.middleware.js";
import { addPayment } from "../controllers/payment.controller.js";
import {
  availabilityLimiter,
  createBookingLimiter,
} from "../middlewares/rateLimit.middleware.js";

const router = express.Router();

router.post(
  "/get-available-slots",
  availabilityLimiter,
  validate(getAvailableSlotsSchema),
  getAvailableSlots,
);

router.post(
  "/create-booking",
  createBookingLimiter,
  validate(createBookingSchema),
  createBooking,
);

router.get("/getallbookings", requireAdmin, getAllBookings);

router.get("/getbooking/:bookingId", requireAdmin, getBookingById);

router.get("/get-today-booking", requireAdmin, getTodayAppointments);

router.post("/add-payment", requireAdmin, addPayment);

router.post("/update-status", requireAdmin, updateBookingStatus);

export default router;
