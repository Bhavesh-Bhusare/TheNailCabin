import mongoose, { type InferSchemaType } from "mongoose";

const AdminSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true },
    password: { type: String, required: true },
    isActive: { type: Boolean, default: true },
    createdAt: { type: Date, default: Date.now },
  },
  { versionKey: false },
);

export type Admin = InferSchemaType<typeof AdminSchema>;
export const AdminModel = mongoose.model("Admin", AdminSchema);
