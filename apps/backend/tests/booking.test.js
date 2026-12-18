// The public booking flow end to end, with reCAPTCHA stubbed to pass.
import { beforeEach, describe, expect, it } from "vitest";
import { verifyCaptcha } from "../services/captcha.service.js";
import { api, freshIp } from "./helpers.js";

const DATE = "2027-02-15";

beforeEach(() => {
  verifyCaptcha.mockResolvedValue(true);
});

const getSlots = () =>
  api()
    .post("/api/v1/bookings/get-available-slots")
    .set("X-Forwarded-For", freshIp())
    .send({ date: DATE, captchaToken: "t" });

describe("public booking flow", () => {
  it("creates the day's 12 hourly slots on first request", async () => {
    const res = await getSlots();
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.date).toBe(DATE);
    expect(res.body.data.slots).toHaveLength(12);
    expect(res.body.data.slots[0]).toMatchObject({
      startTime: "09:00",
      endTime: "10:00",
      isAvailable: true,
    });
  });

  it("books a slot once; a second booking of the same slot gets 409", async () => {
    const day = (await getSlots()).body.data;
    const slot = day.slots[3];
    const book = (mobile) =>
      api()
        .post("/api/v1/bookings/create-booking")
        .set("X-Forwarded-For", freshIp())
        .send({
          customerName: "Test Customer",
          customerMobile: mobile,
          date: DATE,
          dateId: day._id,
          slotId: slot._id,
          captchaToken: "t",
        });

    const first = await book("9876543210");
    expect(first.status).toBe(201);
    expect(first.body).toEqual({
      success: true,
      data: { bookingId: expect.any(String) },
    });

    const second = await book("9876543211");
    expect(second.status).toBe(409);
    expect(second.body.error).toMatchObject({
      code: "CONFLICT",
      message: "Slot unavailable",
    });

    const after = (await getSlots()).body.data.slots.find(
      (s) => s._id === slot._id,
    );
    expect(after.isAvailable).toBe(false);
  });

  it("validates the mobile number with the shared rule", async () => {
    const res = await api()
      .post("/api/v1/bookings/create-booking")
      .set("X-Forwarded-For", freshIp())
      .send({
        customerName: "Test",
        customerMobile: "12345",
        date: DATE,
        dateId: "a".repeat(24),
        slotId: "b".repeat(24),
        captchaToken: "t",
      });
    expect(res.status).toBe(422);
    expect(res.body.error.message).toContain(
      "valid 10-digit Indian mobile number",
    );
  });

  it("answers 403 CAPTCHA_FAILED when the bot check fails", async () => {
    verifyCaptcha.mockResolvedValue(false);
    const res = await getSlots();
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("CAPTCHA_FAILED");
  });
});

describe("admin status changes", () => {
  it("refuses to complete a booking without a payment (400, not a crash)", async () => {
    const { createAdmin, loginToken } = await import("./helpers.js");
    await createAdmin({
      email: "status@example.com",
      password: "local-test-password-9",
    });
    const token = await loginToken(
      "status@example.com",
      "local-test-password-9",
    );

    const day = (await getSlots()).body.data;
    const created = await api()
      .post("/api/v1/bookings/create-booking")
      .set("X-Forwarded-For", freshIp())
      .send({
        customerName: "Pay Later",
        customerMobile: "9123456780",
        date: DATE,
        dateId: day._id,
        slotId: day.slots[6]._id,
        captchaToken: "t",
      });

    const res = await api()
      .post("/api/v1/bookings/update-status")
      .set("Authorization", `Bearer ${token}`)
      .send({ bookingId: created.body.data.bookingId, status: "completed" });
    expect(res.status).toBe(400);
    expect(res.body.error.message).toBe(
      "Cannot complete booking without completed payment",
    );
  });
});
