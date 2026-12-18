import mongoose, { type InferSchemaType } from "mongoose";
import { DEFAULT_SCHEDULE, TIMEZONE } from "@nail-cabin/shared";

const WeeklyHoursSchema = new mongoose.Schema(
  {
    day: { type: Number, required: true, min: 0, max: 6 },
    isOpen: { type: Boolean, required: true },
    open: { type: String, required: true },
    close: { type: String, required: true },
  },
  { _id: false },
);

/** Single document: the studio's opening hours and booking rules. */
const ScheduleSettingsSchema = new mongoose.Schema(
  {
    key: { type: String, default: "default", unique: true },
    timezone: { type: String, default: TIMEZONE },
    slotMinutes: {
      type: Number,
      default: DEFAULT_SCHEDULE.slotMinutes,
      min: 15,
    },
    bufferMinutes: {
      type: Number,
      default: DEFAULT_SCHEDULE.bufferMinutes,
      min: 0,
    },
    capacityPerSlot: {
      type: Number,
      default: DEFAULT_SCHEDULE.capacityPerSlot,
      min: 1,
    },
    leadTimeMinutes: {
      type: Number,
      default: DEFAULT_SCHEDULE.leadTimeMinutes,
      min: 0,
    },
    horizonDays: {
      type: Number,
      default: DEFAULT_SCHEDULE.horizonDays,
      min: 1,
    },
    cancelCutoffMinutes: {
      type: Number,
      default: DEFAULT_SCHEDULE.cancelCutoffMinutes,
      min: 0,
    },
    maxActiveBookingsPerMobile: {
      type: Number,
      default: DEFAULT_SCHEDULE.maxActiveBookingsPerMobile,
      min: 1,
    },
    weeklyHours: {
      type: [WeeklyHoursSchema],
      default: () => DEFAULT_SCHEDULE.weeklyHours,
    },
    updatedAt: { type: Date, default: Date.now },
    updatedBy: { type: String, default: null },
  },
  { versionKey: false, collection: "schedule_settings" },
);

export type ScheduleSettings = InferSchemaType<typeof ScheduleSettingsSchema>;
export const ScheduleSettingsModel = mongoose.model(
  "ScheduleSettings",
  ScheduleSettingsSchema,
);
