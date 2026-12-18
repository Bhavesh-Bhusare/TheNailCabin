import mongoose from "mongoose";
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
      enum: ["cash", "upi", "card"],
      required: true,
    },

    paymentStatus: {
      type: String,
      enum: ["pending", "completed", "failed"],
      default: "completed",
    },

    createdTimestamp: {
      type: Number,
      required: true,
    },
  },
  {
    versionKey: false,
  }
);
const PaymentsModal = mongoose.model("Payment", PaymentSchema);
export default PaymentsModal;
