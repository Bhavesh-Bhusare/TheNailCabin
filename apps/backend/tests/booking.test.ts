// The booking engine end to end, through the HTTP API (reCAPTCHA stubbed).
import { describe, expect, it } from "vitest";
import { zonedDateTime } from "@nail-cabin/shared";
import { BookingModel } from "../src/models/Booking.js";
import { BlockedTimeModel } from "../src/models/BlockedTime.js";
import { ScheduleSettingsModel } from "../src/models/ScheduleSettings.js";
import { admin, api, book, freshIp, freshMobile, inDays } from "./helpers.js";

const availability = (date: string) =>
  api()
    .get(`/api/v1/availability?date=${date}`)
    .set("X-Forwarded-For", freshIp());
const slotStatus = async (date: string, startTime: string) =>
  (await availability(date)).body.data.slots.find(
    (s: { startTime: string }) => s.startTime === startTime,
  )?.status;
const tokenOf = (manageUrl: string) =>
  new URL(manageUrl).searchParams.get("token")!;

describe("availability", () => {
  it("returns the day's slots and writes nothing", async () => {
    const date = inDays(5);
    const before = await BookingModel.estimatedDocumentCount();
    const res = await availability(date);
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      date,
      timezone: "Asia/Kolkata",
      closed: false,
    });
    expect(res.body.data.slots).toHaveLength(12);
    expect(await BookingModel.estimatedDocumentCount()).toBe(before);
  });

  it("rejects past dates and dates beyond the booking window", async () => {
    expect((await availability(inDays(-1))).body.error.code).toBe(
      "DATE_OUT_OF_RANGE",
    );
    expect((await availability(inDays(61))).body.error.code).toBe(
      "DATE_OUT_OF_RANGE",
    );
    expect((await availability("2027-02-30")).status).toBe(422);
  });

  it("shows blocked time", async () => {
    const date = inDays(6);
    await BlockedTimeModel.create({
      date,
      start: "12:00",
      end: "14:00",
      reason: "Lunch",
    });
    const slots = (await availability(date)).body.data.slots;
    expect(
      slots.filter((s: { status: string }) => s.status === "blocked"),
    ).toHaveLength(2);
  });
});

describe("creating bookings", () => {
  it("books a slot and returns a reference and a manage link", async () => {
    const date = inDays(7);
    const res = await book({
      date,
      startTime: "11:00",
      email: "Asha@Example.com",
    });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({
      reference: expect.stringMatching(/^NC-[2-9A-HJKMNP-Z]{6}$/),
      date,
      startTime: "11:00",
      endTime: "12:00",
      manageUrl: expect.stringMatching(
        /^https:\/\/site\.test\/booking\/manage\?token=/,
      ),
    });
    const stored = await BookingModel.findById(res.body.data.bookingId).lean();
    expect(stored).toMatchObject({
      holdsSlot: true,
      seat: 1,
      source: "online",
      bookingStatus: "confirmed",
    });
    expect(stored!.startsAt!.toISOString()).toBe(
      zonedDateTime(date, "11:00").toISOString(),
    );
    // Only a hash of the link's token is stored.
    expect(stored!.manageTokenHash).not.toContain(
      tokenOf(res.body.data.manageUrl),
    );
    expect(await slotStatus(date, "11:00")).toBe("booked");
  });

  it("10 people booking the same slot at once: exactly one wins, nine get 409 SLOT_TAKEN", async () => {
    const date = inDays(8);
    const results = await Promise.all(
      Array.from({ length: 10 }, () => book({ date, startTime: "15:00" })),
    );
    const statuses = results.map((r) => r.status).sort();
    expect(statuses).toEqual([
      201, 409, 409, 409, 409, 409, 409, 409, 409, 409,
    ]);
    for (const r of results.filter((r) => r.status === 409)) {
      expect(r.body.error).toMatchObject({
        code: "SLOT_TAKEN",
        message: "Sorry, this slot was just booked. Please pick another.",
      });
    }
    expect(
      await BookingModel.countDocuments({
        bookingDate: date,
        startTime: "15:00",
        holdsSlot: true,
      }),
    ).toBe(1);
  });

  it("refuses slots that are too soon, not offered, or on a blocked day", async () => {
    const today = inDays(0);
    // 21:00 never exists; 09:00 today is either past or within the 2 h notice... or not offered.
    expect(
      (await book({ date: inDays(9), startTime: "21:00" })).body.error.code,
    ).toBe("SLOT_UNAVAILABLE");
    expect(
      (await book({ date: inDays(9), startTime: "09:30" })).body.error.code,
    ).toBe("SLOT_UNAVAILABLE");
    const early = await book({ date: today, startTime: "09:00" });
    expect([400]).toContain(early.status);
    const date = inDays(10);
    await BlockedTimeModel.create({ date, reason: "Holiday" });
    const res = await book({ date, startTime: "10:00" });
    expect(res.status).toBe(400);
    expect(res.body.error.message).toContain("Holiday");
  });

  it("allows at most 2 upcoming bookings per mobile number", async () => {
    const mobile = freshMobile();
    expect(
      (await book({ date: inDays(11), startTime: "10:00", mobile })).status,
    ).toBe(201);
    expect(
      (await book({ date: inDays(12), startTime: "10:00", mobile })).status,
    ).toBe(201);
    const third = await book({ date: inDays(13), startTime: "10:00", mobile });
    expect(third.status).toBe(409);
    expect(third.body.error.code).toBe("BOOKING_LIMIT");
  });

  it("updates the customer's name and email when they book again", async () => {
    const mobile = freshMobile();
    await book({
      date: inDays(14),
      startTime: "10:00",
      mobile,
      name: "Old Name",
    });
    await book({
      date: inDays(15),
      startTime: "10:00",
      mobile,
      name: "New Name",
      email: "new@example.com",
    });
    const token = await admin();
    const customers = (
      await api()
        .get("/api/v1/admin/customers/get-all-customers")
        .set("Authorization", `Bearer ${token}`)
    ).body.data;
    expect(
      customers.find(
        (c: { customerMobile: string }) => c.customerMobile === mobile,
      ),
    ).toMatchObject({
      customerName: "New Name",
      customerEmail: "new@example.com",
      totalBookings: 2,
    });
  });
});

describe("cancel and reschedule", () => {
  it("cancelling frees the slot at once, and it can be booked again", async () => {
    const date = inDays(16);
    const first = await book({ date, startTime: "12:00" });
    const token = tokenOf(first.body.data.manageUrl);

    const cancel = await api()
      .post(`/api/v1/bookings/manage/${token}/cancel`)
      .set("X-Forwarded-For", freshIp());
    expect(cancel.status).toBe(200);
    expect(cancel.body.data).toMatchObject({
      status: "cancelled",
      canCancel: false,
    });
    expect(await slotStatus(date, "12:00")).toBe("available");

    expect((await book({ date, startTime: "12:00" })).status).toBe(201);
    // Cancelling twice is refused.
    const again = await api()
      .post(`/api/v1/bookings/manage/${token}/cancel`)
      .set("X-Forwarded-For", freshIp());
    expect(again.body.error.code).toBe("INVALID_STATUS_CHANGE");
  });

  it("shows the booking behind a manage link; a wrong token is 404", async () => {
    const res = await book({
      date: inDays(17),
      startTime: "16:00",
      name: "Meera Iyer",
    });
    const view = await api()
      .get(`/api/v1/bookings/manage/${tokenOf(res.body.data.manageUrl)}`)
      .set("X-Forwarded-For", freshIp());
    expect(view.body.data).toMatchObject({
      reference: res.body.data.reference,
      customerName: "Meera Iyer",
      status: "confirmed",
      canCancel: true,
      canReschedule: true,
    });
    const wrong = await api()
      .get(`/api/v1/bookings/manage/${"x".repeat(32)}`)
      .set("X-Forwarded-For", freshIp());
    expect(wrong.status).toBe(404);
  });

  it("reschedules, keeping the reference; frees the old slot; a taken slot is 409", async () => {
    const date = inDays(18);
    const moving = await book({ date, startTime: "10:00" });
    await book({ date, startTime: "14:00" });
    const token = tokenOf(moving.body.data.manageUrl);

    const taken = await api()
      .post(`/api/v1/bookings/manage/${token}/reschedule`)
      .set("X-Forwarded-For", freshIp())
      .send({ date, startTime: "14:00" });
    expect(taken.status).toBe(409);
    expect(taken.body.error.code).toBe("SLOT_TAKEN");

    const moved = await api()
      .post(`/api/v1/bookings/manage/${token}/reschedule`)
      .set("X-Forwarded-For", freshIp())
      .send({ date: inDays(19), startTime: "17:00" });
    expect(moved.status).toBe(200);
    expect(moved.body.data).toMatchObject({
      reference: moving.body.data.reference,
      date: inDays(19),
      startTime: "17:00",
    });
    expect(await slotStatus(date, "10:00")).toBe("available");
    const stored = await BookingModel.findById(
      moving.body.data.bookingId,
    ).lean();
    expect(stored!.rescheduledFrom).toEqual({
      bookingDate: date,
      startTime: "10:00",
    });
  });

  it("customers can't cancel after the cutoff (4 h before); admins can", async () => {
    const res = await book({ date: inDays(20), startTime: "10:00" });
    // Pretend the booking starts in one hour.
    await BookingModel.updateOne(
      { _id: res.body.data.bookingId },
      { startsAt: new Date(Date.now() + 60 * 60 * 1000) },
    );
    const token = tokenOf(res.body.data.manageUrl);
    const late = await api()
      .post(`/api/v1/bookings/manage/${token}/cancel`)
      .set("X-Forwarded-For", freshIp());
    expect(late.status).toBe(409);
    expect(late.body.error.code).toBe("CANCEL_CUTOFF_PASSED");

    const adminCancel = await api()
      .post("/api/v1/bookings/update-status")
      .set("Authorization", `Bearer ${await admin()}`)
      .send({ bookingId: res.body.data.bookingId, status: "cancelled" });
    expect(adminCancel.status).toBe(200);
    expect(
      await BookingModel.findById(res.body.data.bookingId).lean(),
    ).toMatchObject({ holdsSlot: false, cancelledBy: "admin" });
  });
});

describe("status changes and payments (admin)", () => {
  const post = async (path: string, body: object) =>
    api()
      .post(`/api/v1/bookings/${path}`)
      .set("Authorization", `Bearer ${await admin()}`)
      .send(body);

  it("can't complete without a payment; a payment completes the booking", async () => {
    const { bookingId } = (await book({ date: inDays(21), startTime: "10:00" }))
      .body.data;
    const noPay = await post("update-status", {
      bookingId,
      status: "completed",
    });
    expect(noPay.status).toBe(400);
    expect(noPay.body.error.code).toBe("PAYMENT_REQUIRED");

    expect(
      (await post("add-payment", { bookingId, amount: 0, paymentMode: "upi" }))
        .status,
    ).toBe(422);
    expect(
      (
        await post("add-payment", {
          bookingId,
          amount: 99.5,
          paymentMode: "upi",
        })
      ).status,
    ).toBe(422);
    expect(
      (
        await post("add-payment", {
          bookingId,
          amount: 500,
          paymentMode: "upi",
        })
      ).status,
    ).toBe(201);
    // A second payment is allowed (e.g. the balance).
    expect(
      (
        await post("add-payment", {
          bookingId,
          amount: 300,
          paymentMode: "cash",
        })
      ).status,
    ).toBe(201);

    const detail = await api()
      .get(`/api/v1/bookings/getbooking/${bookingId}`)
      .set("Authorization", `Bearer ${await admin()}`);
    expect(detail.body.data).toMatchObject({
      bookingStatus: "completed",
      totalPaid: 800,
    });
    expect(detail.body.data.payments).toHaveLength(2);
    expect(detail.body.data.payment.amount).toBe(500);
    expect(detail.body.data).not.toHaveProperty("manageTokenHash");
  });

  it("refuses payments on cancelled bookings and final-state changes", async () => {
    const { bookingId } = (await book({ date: inDays(22), startTime: "10:00" }))
      .body.data;
    expect(
      (await post("update-status", { bookingId, status: "cancelled" })).status,
    ).toBe(200);
    const pay = await post("add-payment", {
      bookingId,
      amount: 500,
      paymentMode: "cash",
    });
    expect(pay.status).toBe(409);
    const back = await post("update-status", {
      bookingId,
      status: "confirmed",
    });
    expect(back.body.error.code).toBe("INVALID_STATUS_CHANGE");
  });

  it("no-show only after the start; can be undone within 24 h", async () => {
    const { bookingId } = (await book({ date: inDays(23), startTime: "10:00" }))
      .body.data;
    const early = await post("update-status", { bookingId, status: "no_show" });
    expect(early.status).toBe(400);

    await BookingModel.updateOne(
      { _id: bookingId },
      { startsAt: new Date(Date.now() - 60 * 60 * 1000) },
    );
    expect(
      (await post("update-status", { bookingId, status: "no_show" })).status,
    ).toBe(200);
    expect(
      (await post("update-status", { bookingId, status: "confirmed" })).status,
    ).toBe(200);

    await post("update-status", { bookingId, status: "no_show" });
    await BookingModel.updateOne(
      { _id: bookingId },
      { updatedTimestamp: Date.now() - 25 * 60 * 60 * 1000 },
    );
    expect(
      (await post("update-status", { bookingId, status: "confirmed" })).status,
    ).toBe(409);
  });

  it("admin can reschedule a booking", async () => {
    const { bookingId } = (await book({ date: inDays(24), startTime: "10:00" }))
      .body.data;
    const res = await api()
      .post(`/api/v1/bookings/${bookingId}/reschedule`)
      .set("Authorization", `Bearer ${await admin()}`)
      .send({ date: inDays(24), startTime: "18:00" });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      startTime: "18:00",
      endTime: "19:00",
    });
  });
});

describe("today's appointments (IST)", () => {
  it("lists today's bookings that hold their slot, without cancelled ones", async () => {
    const today = inDays(0);
    // Insert directly: today's slots may already be within the 2 h notice.
    const base = {
      customerId: (await BookingModel.findOne().lean())!.customerId,
      bookingDate: today,
      endTime: "23:59",
      createdTimestamp: Date.now(),
    };
    await BookingModel.create([
      { ...base, startTime: "23:00", reference: "NC-TODAY1" },
      {
        ...base,
        startTime: "23:01",
        reference: "NC-TODAY2",
        bookingStatus: "cancelled",
        holdsSlot: false,
      },
    ]);
    const res = await api()
      .get("/api/v1/bookings/get-today-booking")
      .set("Authorization", `Bearer ${await admin()}`);
    const refs = res.body.data.map((b: { reference: string }) => b.reference);
    expect(refs).toContain("NC-TODAY1");
    expect(refs).not.toContain("NC-TODAY2");
  });
});

describe("legacy endpoints (the form deployed before Phase 2)", () => {
  it("get-available-slots returns the old shape from the new engine", async () => {
    const date = inDays(25);
    await book({ date, startTime: "13:00" });
    const res = await api()
      .post("/api/v1/bookings/get-available-slots")
      .set("X-Forwarded-For", freshIp())
      .send({ date, captchaToken: "t" });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ _id: date, date });
    expect(
      res.body.data.slots.find((s: { _id: string }) => s._id === "13:00"),
    ).toMatchObject({ isAvailable: false });
    expect(
      res.body.data.slots.find((s: { _id: string }) => s._id === "14:00"),
    ).toMatchObject({ isAvailable: true });
  });

  it("create-booking books through the new engine", async () => {
    const date = inDays(26);
    const res = await api()
      .post("/api/v1/bookings/create-booking")
      .set("X-Forwarded-For", freshIp())
      .send({
        customerName: "Old Form",
        customerMobile: freshMobile(),
        date,
        dateId: date,
        slotId: "10:00",
        captchaToken: "t",
      });
    expect(res.status).toBe(201);
    expect(res.body.data.reference).toMatch(/^NC-/);
    expect(await slotStatus(date, "10:00")).toBe("booked");
  });

  it("past dates give an empty list rather than an error", async () => {
    const res = await api()
      .post("/api/v1/bookings/get-available-slots")
      .set("X-Forwarded-For", freshIp())
      .send({ date: inDays(-3), captchaToken: "t" });
    expect(res.body.data.slots).toEqual([]);
  });
});

describe("schedule settings", () => {
  it("uses the saved schedule (e.g. closed on Sundays, 30-minute slots)", async () => {
    await ScheduleSettingsModel.create({ slotMinutes: 30 });
    const slots = (await availability(inDays(27))).body.data.slots;
    expect(slots).toHaveLength(24);
    await ScheduleSettingsModel.deleteMany({});
  });
});
