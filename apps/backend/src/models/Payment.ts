import mongoose, { type InferSchemaType } from "mongoose";
import { PAYMENT_MODES, PAYMENT_STATUSES } from "@nail-cabin/shared";

// A booking can have several payments (e.g. advance + balance).
const PaymentSchema = new mongoose.Schema(
  {
    bookingId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Booking",
      required: true,
      index: true,
    },
    /** Whole rupees. */
    amount: { type: Number, required: true, min: 1 },
    paymentMode: { type: String, enum: PAYMENT_MODES, required: true },
    /** Always "completed" for cash/UPI/card; "pending"/"failed" are for future online payments. */
    paymentStatus: {
      type: String,
      enum: PAYMENT_STATUSES,
      default: "completed",
    },
    createdTimestamp: { type: Number, required: true },
  },
  { versionKey: false },
);

export type Payment = InferSchemaType<typeof PaymentSchema>;
export const PaymentModel = mongoose.model("Payment", PaymentSchema);
