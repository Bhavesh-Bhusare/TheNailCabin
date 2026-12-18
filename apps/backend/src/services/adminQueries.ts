import mongoose, { type PipelineStage } from "mongoose";
import { todayIST } from "@nail-cabin/shared";
import { badRequest, notFound } from "../lib/errors.js";
import { BookingModel } from "../models/Booking.js";
import { CustomerModel } from "../models/Customer.js";

// Shapes match what the Admin app reads: booking fields + `customer`,
// `payment` (first payment, as before) and now `payments` + `totalPaid`.
const withCustomerAndPayments: PipelineStage[] = [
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
      totalPaid: { $sum: "$payments.amount" },
    },
  },
  { $project: { manageTokenHash: 0 } },
];

export function listBookings() {
  return BookingModel.aggregate([
    ...withCustomerAndPayments,
    { $sort: { createdTimestamp: -1 } },
  ]);
}

export async function getBooking(bookingId: string) {
  if (!mongoose.Types.ObjectId.isValid(bookingId))
    throw badRequest("Invalid booking id");
  const [booking] = await BookingModel.aggregate([
    { $match: { _id: new mongoose.Types.ObjectId(bookingId) } },
    ...withCustomerAndPayments,
  ]);
  if (!booking) throw notFound("Booking not found");
  return booking;
}

/** Today's (IST) appointments that still hold their slot: cancelled ones are left out. */
export function todaysAppointments(now: Date = new Date()) {
  return BookingModel.aggregate([
    { $match: { bookingDate: todayIST(now), holdsSlot: true } },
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
        reference: 1,
        bookingDate: 1,
        startTime: 1,
        endTime: 1,
        bookingStatus: 1,
        "customer.customerName": 1,
        "customer.customerMobile": 1,
      },
    },
    { $sort: { startTime: 1 } },
  ]);
}

export function listCustomers() {
  return CustomerModel.aggregate([
    { $match: { isDeleted: false } },
    {
      $lookup: {
        from: "bookings",
        localField: "_id",
        foreignField: "customerId",
        as: "bookings",
      },
    },
    {
      $lookup: {
        from: "payments",
        let: { bookingIds: "$bookings._id" },
        pipeline: [
          {
            $match: {
              $expr: {
                $and: [
                  { $in: ["$bookingId", "$$bookingIds"] },
                  { $eq: ["$paymentStatus", "completed"] },
                ],
              },
            },
          },
        ],
        as: "payments",
      },
    },
    {
      $addFields: {
        totalBookings: { $size: "$bookings" },
        totalRevenue: { $sum: "$payments.amount" },
      },
    },
    { $project: { bookings: 0, payments: 0, isDeleted: 0 } },
    { $sort: { totalRevenue: -1 } },
  ]);
}
