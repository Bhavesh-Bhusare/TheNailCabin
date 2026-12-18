import CustomerModel from "../models/Customer.model.js";
import PaymentsModal from "../models/Payments.model.js";
import BookingModel from "../models/Bookings.model.js";

export async function getDashboardStats(req, res, next) {
  try {
    const now = new Date();

    const startOfToday = new Date(now.setHours(0, 0, 0, 0)).getTime();

    const startOfThisMonth = new Date(
      new Date().getFullYear(),
      new Date().getMonth(),
      1
    ).getTime();

    const startOfLastMonth = new Date(
      new Date().getFullYear(),
      new Date().getMonth() - 1,
      1
    ).getTime();

    const endOfLastMonth = startOfThisMonth;

    const [
      totalCustomers,
      totalEarningsAgg,
      todayRevenueAgg,
      thisMonthAgg,
      lastMonthAgg,
    ] = await Promise.all([
      CustomerModel.countDocuments({ isDeleted: false }),

      PaymentsModal.aggregate([
        { $match: { paymentStatus: "completed" } },
        { $group: { _id: null, total: { $sum: "$amount" } } },
      ]),

      PaymentsModal.aggregate([
        {
          $match: {
            paymentStatus: "completed",
            createdTimestamp: { $gte: startOfToday },
          },
        },
        { $group: { _id: null, total: { $sum: "$amount" } } },
      ]),

      PaymentsModal.aggregate([
        {
          $match: {
            paymentStatus: "completed",
            createdTimestamp: { $gte: startOfThisMonth },
          },
        },
        { $group: { _id: null, total: { $sum: "$amount" } } },
      ]),

      PaymentsModal.aggregate([
        {
          $match: {
            paymentStatus: "completed",
            createdTimestamp: { $gte: startOfLastMonth, $lt: endOfLastMonth },
          },
        },
        { $group: { _id: null, total: { $sum: "$amount" } } },
      ]),
    ]);

    const totalEarnings = totalEarningsAgg[0]?.total || 0;
    const todayRevenue = todayRevenueAgg[0]?.total || 0;
    const thisMonthRevenue = thisMonthAgg[0]?.total || 0;
    const lastMonthRevenue = lastMonthAgg[0]?.total || 0;

    let growthPercentage = 0;

    if (lastMonthRevenue === 0 && thisMonthRevenue > 0) {
      growthPercentage = 100;
    } else if (lastMonthRevenue > 0 && thisMonthRevenue === 0) {
      growthPercentage = -100;
    } else if (lastMonthRevenue > 0) {
      growthPercentage =
        ((thisMonthRevenue - lastMonthRevenue) / lastMonthRevenue) * 100;
    }

    const formatCurrency = (value) => "₹ " + value.toLocaleString("en-IN");

    res.send({
      success: true,
      data: [
        { label: "Total Customers", value: totalCustomers.toLocaleString() },
        { label: "Total Earnings", value: formatCurrency(totalEarnings) },
        { label: "Today's Revenue", value: formatCurrency(todayRevenue) },
        {
          label: "Monthly Growth",
          value: `${growthPercentage >= 0 ? "+" : ""}${growthPercentage.toFixed(
            1
          )}% (${formatCurrency(thisMonthRevenue)})`,
        },
      ],
    });
  } catch (error) {
    next(error);
  }
}

export async function getEarningsTrend(req, res, next) {
  try {
    const range = req.query.range || "7d";
    const year = parseInt(req.query.year);
    const month = parseInt(req.query.month); // 1–12

    let startDate, endDate;

    const today = new Date();

    if (range === "month") {
      if (year && month) {
        startDate = new Date(year, month - 1, 1);
      } else {
        startDate = new Date(today.getFullYear(), today.getMonth(), 1);
      }

      endDate = new Date(startDate.getFullYear(), startDate.getMonth() + 1, 0);
    } else {
      endDate = today;
      const days = range === "7d" ? 6 : range === "15d" ? 14 : 29;
      startDate = new Date();
      startDate.setDate(today.getDate() - days);
    }

    const data = await PaymentsModal.aggregate([
      {
        $match: {
          paymentStatus: "completed",
          createdTimestamp: {
            $gte: startDate.getTime(),
            $lte: endDate.getTime(),
          },
        },
      },
      {
        $group: {
          _id: {
            $dateToString: {
              format: "%Y-%m-%d",
              date: { $toDate: "$createdTimestamp" },
            },
          },
          earnings: { $sum: "$amount" },
        },
      },
      { $sort: { _id: 1 } },
    ]);

    const map = new Map(data.map((d) => [d._id, d.earnings]));
    const result = [];

    for (
      let d = new Date(startDate);
      d <= endDate;
      d.setDate(d.getDate() + 1)
    ) {
      const key = d.toISOString().slice(0, 10);
      result.push({
        date: key,
        earnings: map.get(key) || 0,
      });
    }

    res.send({ success: true, data: result });
  } catch (error) {
    next(error);
  }
}
