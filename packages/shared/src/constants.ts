// Business-wide constants. One place, so the backend, the public site and the
// admin app can never disagree.

export const TIMEZONE = "Asia/Kolkata";

export const BOOKING_STATUSES = [
  "confirmed",
  "completed",
  "cancelled",
  "no_show",
] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];

export const BOOKING_SOURCES = ["online", "admin"] as const;
export type BookingSource = (typeof BOOKING_SOURCES)[number];

export const CANCELLED_BY = ["customer", "admin"] as const;
export type CancelledBy = (typeof CANCELLED_BY)[number];

export const PAYMENT_MODES = ["cash", "upi", "card"] as const;
export type PaymentMode = (typeof PAYMENT_MODES)[number];

export const PAYMENT_STATUSES = ["pending", "completed", "failed"] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const SLOT_STATUSES = [
  "available",
  "booked",
  "past",
  "blocked",
] as const;
export type SlotStatus = (typeof SLOT_STATUSES)[number];

export interface WeeklyHours {
  /** 0 = Sunday ... 6 = Saturday */
  day: number;
  isOpen: boolean;
  /** "HH:mm" */
  open: string;
  /** "HH:mm" */
  close: string;
}

export interface Schedule {
  timezone: string;
  slotMinutes: number;
  bufferMinutes: number;
  capacityPerSlot: number;
  /** Minimum notice: slots starting sooner than this are not bookable. */
  leadTimeMinutes: number;
  /** How many days ahead customers can book. */
  horizonDays: number;
  /** Customers can cancel or reschedule until this long before the start. */
  cancelCutoffMinutes: number;
  /** Upcoming confirmed bookings allowed per mobile number. */
  maxActiveBookingsPerMobile: number;
  weeklyHours: WeeklyHours[];
}

/** Used until the owner changes the schedule (Admin, Phase 4). */
export const DEFAULT_SCHEDULE: Schedule = {
  timezone: TIMEZONE,
  slotMinutes: 60,
  bufferMinutes: 0,
  capacityPerSlot: 1,
  leadTimeMinutes: 120,
  horizonDays: 60,
  cancelCutoffMinutes: 240,
  maxActiveBookingsPerMobile: 2,
  weeklyHours: [0, 1, 2, 3, 4, 5, 6].map((day) => ({
    day,
    isOpen: true,
    open: "09:00",
    close: "21:00",
  })),
};
