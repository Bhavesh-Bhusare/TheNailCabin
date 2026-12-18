import moment from "moment";
import { verifyCaptcha } from "../services/captcha.service.js";
import DailySlotModel from "../models/Slots.model.js";
import { HttpStatusCode } from "axios";
import { createDailySlots } from "../services/slot.service.js";
import httpErrors from "http-errors";
import { ok } from "@nail-cabin/shared";
import { captchaFailed } from "../lib/errors.js";

export async function getAvailableSlots(req, res, next) {
  try {
    const { date, captchaToken } = req.body;

    // 1️⃣ Verify captcha
    const isHuman = await verifyCaptcha(captchaToken);
    if (!isHuman) {
      throw captchaFailed();
    }

    // 2️⃣ Validate date
    const m = moment(date, "YYYY-MM-DD", true);
    if (!m.isValid()) {
      throw httpErrors.BadRequest("Invalid date format");
    }

    const formattedDate = m.format("YYYY-MM-DD");

    // 3️⃣ Fetch or create slots
    let existingSlots = await DailySlotModel.findOne({
      date: formattedDate,
      isDeleted: false,
    });

    if (!existingSlots) {
      existingSlots = await createDailySlots(formattedDate);
    }

    return res.status(HttpStatusCode.Ok).send(ok(existingSlots));
  } catch (error) {
    next(error);
  }
}
