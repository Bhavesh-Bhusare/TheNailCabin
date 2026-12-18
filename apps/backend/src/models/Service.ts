import mongoose, { type InferSchemaType } from "mongoose";

const ServiceSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    description: { type: String, default: null },
    /** Whole rupees. */
    priceFrom: { type: Number, required: true, min: 0 },
    priceTo: { type: Number, default: null },
    imageUrl: { type: String, default: null },
    isActive: { type: Boolean, default: true },
    sortOrder: { type: Number, default: 0 },
  },
  { versionKey: false, collection: "services", timestamps: true },
);

export type Service = InferSchemaType<typeof ServiceSchema>;
export const ServiceModel = mongoose.model("Service", ServiceSchema);
