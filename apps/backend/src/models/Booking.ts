import mongoose, { type InferSchemaType } from "mongoose";
import {
  BOOKING_SOURCES,
  BOOKING_STATUSES,
  CANCELLED_BY,
} from "@nail-cabin/shared";

/** Name of the index that makes double booking impossible. */
export const SLOT_INDEX = "slot_hold_unique";

// Field names of the original model (bookingStatus, *Timestamp) are kept, so
// existing records and the Admin app keep working; the migration only adds
// the new fields to old records.
const BookingSchema = new mongoose.Schema(
  {
    /** Human-friendly id, e.g. "NC-7K3P9Q". */
    reference: { type: String },
    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Customers",
      required: true,
      index: true,
    },
    serviceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Service",
      default: null,
    },

    /** Calendar date in the studio's time zone, "YYYY-MM-DD". */
    bookingDate: { type: String, required: true, index: true },
    startTime: { type: String, required: true },
    endTime: { type: String, required: true },
    /** UTC instant of the start, for sorting and reminders. */
    startsAt: { type: Date, index: true },
    /** Which of the slot's places this booking holds (capacityPerSlot > 1 later). */
    seat: { type: Number, default: 1 },

    bookingStatus: {
      type: String,
      enum: BOOKING_STATUSES,
      default: "confirmed",
      index: true,
    },
    /** True while the booking occupies its slot; false once cancelled. */
    holdsSlot: { type: Boolean, default: true },
    /** sha256 of the secret token in the customer's manage link. */
    manageTokenHash: { type: String },
    source: { type: String, enum: BOOKING_SOURCES, default: "online" },

    notes: { type: String, default: null },
    cancelledBy: { type: String, enum: [...CANCELLED_BY, null], default: null },
    rescheduledFrom: {
      type: new mongoose.Schema(
        { bookingDate: String, startTime: String },
        { _id: false },
      ),
      default: null,
    },
    reminderSentAt: { type: Date, default: null },

    /** Old slot model (before Phase 2); kept on old records only. */
    dateId: { type: mongoose.Schema.Types.ObjectId },
    slotId: { type: mongoose.Schema.Types.ObjectId },

    isDeleted: { type: Boolean, default: false },
    createdTimestamp: { type: Number, required: true },
    updatedTimestamp: { type: Number, default: null },
    cancelledTimestamp: { type: Number, default: null },
  },
  { versionKey: false },
);

// The double-booking guarantee: one active booking per date + time + seat.
// Cancelled bookings set holdsSlot:false and drop out of the index, which
// frees the slot immediately.
BookingSchema.index(
  { bookingDate: 1, startTime: 1, seat: 1 },
  {
    name: SLOT_INDEX,
    unique: true,
    partialFilterExpression: { holdsSlot: true },
  },
);
BookingSchema.index(
  { reference: 1 },
  {
    name: "reference_unique",
    unique: true,
    partialFilterExpression: { reference: { $type: "string" } },
  },
);
BookingSchema.index(
  { manageTokenHash: 1 },
  {
    name: "manage_token_unique",
    unique: true,
    partialFilterExpression: { manageTokenHash: { $type: "string" } },
  },
);

export type Booking = InferSchemaType<typeof BookingSchema>;
export const BookingModel = mongoose.model("Booking", BookingSchema);
