import {
  addDays,
  dayRange,
  TIMEZONE,
  todayIST,
  zonedDateTime,
} from "@nail-cabin/shared";
import { CustomerModel } from "../models/Customer.js";
import { PaymentModel } from "../models/Payment.js";

async function revenueBetween(from?: Date, to?: Date): Promise<number> {
  const createdTimestamp: Record<string, number> = {};
  if (from) createdTimestamp.$gte = from.getTime();
  if (to) createdTimestamp.$lt = to.getTime();
  const [row] = await PaymentModel.aggregate<{ total: number }>([
    {
      $match: {
        paymentStatus: "completed",
        ...(from || to ? { createdTimestamp } : {}),
      },
    },
    { $group: { _id: null, total: { $sum: "$amount" } } },
  ]);
  return row?.total ?? 0;
}

/** First day of the IST month containing `dateKey`, shifted by `months`. */
function monthStart(dateKey: string, months = 0): string {
  const [y, m] = dateKey.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + months, 1));
  return d.toISOString().slice(0, 10);
}

const formatCurrency = (value: number) => "₹ " + value.toLocaleString("en-IN");

/** Dashboard cards. Day and month boundaries are in IST. */
export async function dashboardStats(now: Date = new Date()) {
  const today = todayIST(now);
  const thisMonth = zonedDateTime(monthStart(today), "00:00");
  const lastMonth = zonedDateTime(monthStart(today, -1), "00:00");

  const [
    totalCustomers,
    totalEarnings,
    todayRevenue,
    thisMonthRevenue,
    lastMonthRevenue,
  ] = await Promise.all([
    CustomerModel.countDocuments({ isDeleted: false }),
    revenueBetween(),
    revenueBetween(dayRange(today).start),
    revenueBetween(thisMonth),
    revenueBetween(lastMonth, thisMonth),
  ]);

  let growth = 0;
  if (lastMonthRevenue === 0 && thisMonthRevenue > 0) growth = 100;
  else if (lastMonthRevenue > 0)
    growth = ((thisMonthRevenue - lastMonthRevenue) / lastMonthRevenue) * 100;

  return [
    { label: "Total Customers", value: totalCustomers.toLocaleString("en-IN") },
    { label: "Total Earnings", value: formatCurrency(totalEarnings) },
    { label: "Today's Revenue", value: formatCurrency(todayRevenue) },
    {
      label: "Monthly Growth",
      value: `${growth >= 0 ? "+" : ""}${growth.toFixed(1)}% (${formatCurrency(thisMonthRevenue)})`,
    },
  ];
}

/** Daily earnings for the chart, bucketed by IST calendar day. */
export async function earningsTrend(
  query: { range?: string; year?: string; month?: string },
  now: Date = new Date(),
) {
  const today = todayIST(now);
  let from: string;
  let to: string; // inclusive
  if (query.range === "month") {
    const year = Number.parseInt(query.year ?? "", 10);
    const month = Number.parseInt(query.month ?? "", 10);
    from =
      year && month >= 1 && month <= 12
        ? `${year}-${String(month).padStart(2, "0")}-01`
        : monthStart(today);
    to = addDays(monthStart(from, 1), -1);
  } else {
    const days = query.range === "15d" ? 14 : query.range === "30d" ? 29 : 6;
    from = addDays(today, -days);
    to = today;
  }

  const rows = await PaymentModel.aggregate<{ _id: string; earnings: number }>([
    {
      $match: {
        paymentStatus: "completed",
        createdTimestamp: {
          $gte: dayRange(from).start.getTime(),
          $lt: dayRange(to).end.getTime(),
        },
      },
    },
    {
      $group: {
        _id: {
          $dateToString: {
            format: "%Y-%m-%d",
            date: { $toDate: "$createdTimestamp" },
            timezone: TIMEZONE,
          },
        },
        earnings: { $sum: "$amount" },
      },
    },
  ]);

  const byDay = new Map(rows.map((r) => [r._id, r.earnings]));
  const result: { date: string; earnings: number }[] = [];
  for (let d = from; d <= to; d = addDays(d, 1))
    result.push({ date: d, earnings: byDay.get(d) ?? 0 });
  return result;
}
