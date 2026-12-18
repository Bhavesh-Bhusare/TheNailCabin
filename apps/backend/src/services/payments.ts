import { ERROR_CODES, type PaymentMode } from "@nail-cabin/shared";
import { conflict, notFound } from "../lib/errors.js";
import { BookingModel } from "../models/Booking.js";
import { PaymentModel } from "../models/Payment.js";

/**
 * Records a cash/UPI/card payment. A booking can have several payments; the
 * first one on a confirmed booking marks it completed (as before).
 */
export async function addPayment(input: {
  bookingId: string;
  amount: number;
  paymentMode: PaymentMode;
}) {
  const booking = await BookingModel.findById(input.bookingId);
  if (!booking) throw notFound("Booking not found");
  if (
    booking.bookingStatus === "cancelled" ||
    booking.bookingStatus === "no_show"
  )
    throw conflict(
      `Can't add a payment to a ${booking.bookingStatus.replace("_", "-")} booking.`,
      ERROR_CODES.INVALID_STATUS_CHANGE,
    );

  const ts = Date.now();
  const payment = await PaymentModel.create({
    bookingId: booking._id,
    amount: input.amount,
    paymentMode: input.paymentMode,
    paymentStatus: "completed",
    createdTimestamp: ts,
  });

  if (booking.bookingStatus === "confirmed") {
    booking.bookingStatus = "completed";
    booking.updatedTimestamp = ts;
    await booking.save();
  }
  return payment;
}
