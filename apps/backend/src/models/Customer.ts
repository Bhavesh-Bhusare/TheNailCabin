import mongoose, { type InferSchemaType } from "mongoose";

const CustomerSchema = new mongoose.Schema(
  {
    customerName: { type: String, required: true, trim: true },
    customerMobile: { type: String, required: true, trim: true },
    customerEmail: { type: String, default: null, trim: true },
    isDeleted: { type: Boolean, default: false },
    createdTimestamp: { type: Number, required: true },
    updatedTimestamp: { type: Number, default: null },
  },
  { versionKey: false },
);

CustomerSchema.index({ customerMobile: 1 }, { unique: true });

export type Customer = InferSchemaType<typeof CustomerSchema>;
export const CustomerModel = mongoose.model("Customers", CustomerSchema);
