// Business-wide constants. Kept in one place so the backend, the public site
// and the admin app can never disagree.

export const TIMEZONE = "Asia/Kolkata";

export const BOOKING_STATUSES = Object.freeze([
  "confirmed",
  "cancelled",
  "completed",
]);
export const PAYMENT_MODES = Object.freeze(["cash", "upi", "card"]);
export const PAYMENT_STATUSES = Object.freeze([
  "pending",
  "completed",
  "failed",
]);
