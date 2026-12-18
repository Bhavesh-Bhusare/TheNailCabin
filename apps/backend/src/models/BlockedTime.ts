import mongoose, { type InferSchemaType } from "mongoose";

/** A holiday or break. No start/end = the whole day is blocked. */
const BlockedTimeSchema = new mongoose.Schema(
  {
    date: { type: String, required: true, index: true },
    start: { type: String, default: null },
    end: { type: String, default: null },
    reason: { type: String, default: null },
    createdBy: { type: String, default: null },
    createdAt: { type: Date, default: Date.now },
  },
  { versionKey: false, collection: "blocked_times" },
);

export type BlockedTime = InferSchemaType<typeof BlockedTimeSchema>;
export const BlockedTimeModel = mongoose.model(
  "BlockedTime",
  BlockedTimeSchema,
);
