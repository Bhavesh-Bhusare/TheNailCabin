import mongoose from "mongoose";
import { PAYMENT_MODES, PAYMENT_STATUSES } from "@nail-cabin/shared";
const { Schema } = mongoose;

const PaymentSchema = new Schema(
  {
    bookingId: {
      type: Schema.Types.ObjectId,
      ref: "Booking",
      required: true,
      index: true,
    },

    amount: {
      type: Number,
      required: true,
      min: 0,
    },

    paymentMode: {
      type: String,
      enum: [...PAYMENT_MODES],
      required: true,
    },

    paymentStatus: {
      type: String,
      enum: [...PAYMENT_STATUSES],
      default: "completed",
    },

    createdTimestamp: {
      type: Number,
      required: true,
    },
  },
  {
    versionKey: false,
  },
);
const PaymentsModal = mongoose.model("Payment", PaymentSchema);
export default PaymentsModal;
