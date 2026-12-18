import mongoose from "mongoose";
import moment from "moment";
import httpErrors from "http-errors";
import { HttpStatusCode } from "axios";

import DailySlotModel from "../models/Slots.model.js";
import BookingModel from "../models/Bookings.model.js";
import { findOrCreateCustomer } from "../services/customer.service.js";
import { verifyCaptcha } from "../services/captcha.service.js";

export async function createBooking(req, res, next) {
  try {
    const {
      customerName,
      customerMobile,
      customerEmail,
      date,
      dateId,
      slotId,
      captchaToken,
    } = req.body;

    const isHuman = await verifyCaptcha(captchaToken);

    if (!isHuman) {
      throw httpErrors.BadRequest("Bot verification failed");
    }

    if (!customerName || !customerMobile || !date || !dateId || !slotId) {
      throw httpErrors.BadRequest("Missing required fields");
    }

    const m = moment(date, "YYYY-MM-DD", true);
    if (!m.isValid()) throw new Error("Invalid date format");

    // Find Slot deatails
    const dailySlot = await DailySlotModel.findOne({
      _id: dateId,
      date: m.format("YYYY-MM-DD"),
    });

    if (!dailySlot) throw httpErrors.NotFound("Date not found");

    const slot = dailySlot.slots.id(slotId);
    if (!slot || !slot.isAvailable)
      throw httpErrors.Conflict("Slot unavailable");

    // Find or create a customer
    const customer = await findOrCreateCustomer({
      customerName,
      customerMobile,
      customerEmail,
    });

    // create booking
    const [booking] = await BookingModel.create([
      {
        dateId,
        slotId,
        customerId: customer._id,
        bookingDate: m.format("YYYY-MM-DD"),
        startTime: slot.startTime,
        endTime: slot.endTime,
        createdTimestamp: Date.now(),
      },
    ]);

    // Update slot
    slot.isAvailable = false;
    await dailySlot.save();

    res.status(HttpStatusCode.Created).send({
      success: true,
      message: "Booking created successfully",
      bookingId: booking._id,
    });
  } catch (error) {
    console.log(error);
    next(error);
  }
}
export async function getAllBookings(req, res, next) {
  try {
    const bookings = await BookingModel.aggregate([
      {
        $lookup: {
          from: "customers",
          localField: "customerId",
          foreignField: "_id",
          as: "customer",
        },
      },
      { $unwind: "$customer" },

      {
        $lookup: {
          from: "payments",
          localField: "_id",
          foreignField: "bookingId",
          as: "payments",
        },
      },

      {
        $addFields: {
          payment: { $arrayElemAt: ["$payments", 0] },
        },
      },

      {
        $project: {
          payments: 0,
        },
      },

      { $sort: { createdTimestamp: -1 } },
    ]);

    res.send({ error: false, data: bookings });
  } catch (error) {
    next(error);
  }
}

export async function getBookingById(req, res, next) {
  try {
    const { bookingId } = req.params;
    console.log(bookingId);

    if (!mongoose.Types.ObjectId.isValid(bookingId))
      throw new Error("Invalid booking id");

    const booking = await BookingModel.aggregate([
      { $match: { _id: new mongoose.Types.ObjectId(bookingId) } },

      {
        $lookup: {
          from: "customers",
          localField: "customerId",
          foreignField: "_id",
          as: "customer",
        },
      },
      { $unwind: "$customer" },

      {
        $lookup: {
          from: "payments",
          localField: "_id",
          foreignField: "bookingId",
          as: "payments",
        },
      },
      {
        $addFields: {
          payment: { $arrayElemAt: ["$payments", 0] },
        },
      },

      {
        $project: {
          payments: 0,
        },
      },
    ]);

    if (!booking.length) throw new Error("Booking not found");

    res.send({ error: false, data: booking[0] });
  } catch (error) {
    next(error);
  }
}

export async function getTodayAppointments(req, res, next) {
  try {
    const m = moment(new Date(), "YYYY-MM-DD", true);
    const today = m.format("YYYY-MM-DD"); // YYYY-MM-DD

    const appointments = await BookingModel.aggregate([
      {
        $match: { bookingDate: today },
      },

      {
        $lookup: {
          from: "customers",
          localField: "customerId",
          foreignField: "_id",
          as: "customer",
        },
      },
      { $unwind: "$customer" },
      {
        $project: {
          _id: 1,
          bookingDate: 1,
          startTime: 1,
          endTime: 1,
          "customer.customerName": 1,
          "customer.customerMobile": 1,
        },
      },
      { $sort: { startTime: 1 } },
    ]);

    res.send({ success: true, data: appointments });
  } catch (error) {
    next(error);
  }
}

export async function updateBookingStatus(req, res, next) {
  try {
    const { bookingId, status } = req.body;

    if (!bookingId || !status)
      throw httpErrors.BadRequest("bookingId and status are required");

    const allowedStatuses = ["confirmed", "cancelled", "completed"];
    if (!allowedStatuses.includes(status))
      throw httpErrors.BadRequest("Invalid booking status");

    const booking = await BookingModel.findById(bookingId);
    if (!booking) throw httpErrors.NotFound("Booking not found");

    if (["cancelled", "completed"].includes(booking.bookingStatus))
      throw httpErrors.Conflict(`Booking already ${booking.bookingStatus}`);

    // 🟡 If completing → ensure payment exists
    if (status === "completed") {
      const payment = await PaymentModel.findOne({
        bookingId,
        paymentStatus: "completed",
      });

      if (!payment)
        throw httpErrors.BadRequest(
          "Cannot complete booking without completed payment"
        );
    }

    booking.bookingStatus = status;
    booking.updatedTimestamp = Date.now();

    if (status === "cancelled") {
      booking.cancelledTimestamp = Date.now();

      // 🔓 Release slot
      await DailySlotModel.updateOne(
        { _id: booking.dateId, "slots._id": booking.slotId },
        { $set: { "slots.$.is_available": true } }
      );
    }

    await booking.save();

    res.send({
      success: true,
      message: `Booking marked as ${status}`,
    });
  } catch (error) {
    next(error);
  }
}
