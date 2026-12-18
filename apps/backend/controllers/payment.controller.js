import httpErrors from "http-errors";
import { HttpStatusCode } from "axios";
import BookingModel from "../models/Bookings.model.js";
import PaymentsModal from "../models/Payments.model.js";

export async function addPayment(req, res, next) {
  try {
    const { bookingId, amount, paymentMode } = req.body;

    if (!bookingId || !amount || !paymentMode)
      throw httpErrors.BadRequest("Missing required fields");

    if (!["cash", "upi", "card"].includes(paymentMode))
      throw httpErrors.BadRequest("Invalid payment mode");

    const booking = await BookingModel.findById(bookingId);
    if (!booking) throw httpErrors.NotFound("Booking not found");

    if (booking.bookingStatus === "completed")
      throw httpErrors.Conflict("Booking already completed");

    const payment = await PaymentsModal.create({
      bookingId,
      amount,
      paymentMode,
      paymentStatus: "completed",
      createdTimestamp: Date.now(),
    });

    // 🟢 Auto-complete booking after payment
    booking.bookingStatus = "completed";
    booking.updatedTimestamp = Date.now();
    await booking.save();

    res.status(HttpStatusCode.Created).send({
      success: true,
      message: "Payment added and booking completed",
      data: payment,
    });
  } catch (error) {
    next(error);
  }
}
