import { DEFAULT_SCHEDULE, type Schedule } from "@nail-cabin/shared";
import { ScheduleSettingsModel } from "../models/ScheduleSettings.js";

/** The current schedule (defaults until the owner saves one). */
export async function getSchedule(): Promise<Schedule> {
  const doc = await ScheduleSettingsModel.findOne({ key: "default" }).lean();
  if (!doc) return DEFAULT_SCHEDULE;
  return {
    timezone: doc.timezone ?? DEFAULT_SCHEDULE.timezone,
    slotMinutes: doc.slotMinutes ?? DEFAULT_SCHEDULE.slotMinutes,
    bufferMinutes: doc.bufferMinutes ?? DEFAULT_SCHEDULE.bufferMinutes,
    capacityPerSlot: doc.capacityPerSlot ?? DEFAULT_SCHEDULE.capacityPerSlot,
    leadTimeMinutes: doc.leadTimeMinutes ?? DEFAULT_SCHEDULE.leadTimeMinutes,
    horizonDays: doc.horizonDays ?? DEFAULT_SCHEDULE.horizonDays,
    cancelCutoffMinutes:
      doc.cancelCutoffMinutes ?? DEFAULT_SCHEDULE.cancelCutoffMinutes,
    maxActiveBookingsPerMobile:
      doc.maxActiveBookingsPerMobile ??
      DEFAULT_SCHEDULE.maxActiveBookingsPerMobile,
    weeklyHours: doc.weeklyHours?.length
      ? doc.weeklyHours
      : DEFAULT_SCHEDULE.weeklyHours,
  };
}
