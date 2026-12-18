import CustomerModel from "../models/Customer.model.js";
import { findOrCreateCustomer } from "../services/customer.service.js";
import { HttpStatusCode } from "axios";

export async function createOrGetCustomer(req, res, next) {
  try {
    const customer = await findOrCreateCustomer(req.body);
    res.status(HttpStatusCode.Ok).send({ error: false, data: customer });
  } catch (error) {
    next(error);
  }
}

export async function getAllCustomers(req, res, next) {
  try {
    const customers = await CustomerModel.aggregate([
      {
        $match: { isDeleted: false },
      },

      // 🔹 Join bookings
      {
        $lookup: {
          from: "bookings",
          localField: "_id",
          foreignField: "customerId",
          as: "bookings",
        },
      },

      // 🔹 Join payments via bookings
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

      // 🔹 Calculate stats
      {
        $addFields: {
          totalBookings: { $size: "$bookings" },
          totalRevenue: { $sum: "$payments.amount" },
        },
      },

      // 🔹 Shape response
      {
        $project: {
          bookings: 0,
          payments: 0,
          isDeleted: 0,
        },
      },

      { $sort: { totalRevenue: -1 } },
    ]);

    res.send({
      success: true,
      data: customers,
    });
  } catch (error) {
    next(error);
  }
}
