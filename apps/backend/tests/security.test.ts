// The Phase 0 security fixes, as regression tests.
import { beforeAll, describe, expect, it, vi } from "vitest";
import mongoose from "mongoose";
import { AdminModel } from "../src/models/Admin.js";
import { BookingModel } from "../src/models/Booking.js";
import { verifyCaptcha } from "../src/services/captcha.js";
import { api, createAdmin, freshIp, inDays, loginToken } from "./helpers.js";

const ADMIN = { email: "owner@example.com", password: "local-test-password-1" };
const OTHER = {
  email: "second@example.com",
  password: "local-test-password-2",
};
const GENERIC_500 = "Something went wrong. Please try again later.";

beforeAll(async () => {
  await createAdmin(ADMIN);
  await createAdmin(OTHER);
});

describe("admin registration is gone", () => {
  it("POST /admin/register -> 404 without echoing the URL", async () => {
    const res = await api()
      .post("/api/v1/admin/register")
      .send({ name: "x", email: "e@x.com", password: "p" });
    expect(res.status).toBe(404);
    expect(res.text).not.toContain("/admin/register");
  });
});

describe("login input validation (NoSQL operator injection)", () => {
  it.each([
    [{ email: { $ne: null }, password: "x" }],
    [{ email: ADMIN.email, password: { $gt: "" } }],
  ])("rejects %j with 422", async (body) => {
    const res = await api()
      .post("/api/v1/admin/login")
      .set("X-Forwarded-For", freshIp())
      .send(body);
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });
});

describe("login and admin auth", () => {
  it("logs in with a mixed-case email and returns a token", async () => {
    const res = await api()
      .post("/api/v1/admin/login")
      .set("X-Forwarded-For", freshIp())
      .send({ email: "Second@Example.com", password: OTHER.password });
    expect(res.status).toBe(200);
    expect(res.body.data.token).toEqual(expect.any(String));
    expect(res.body.data.admin).toMatchObject({
      email: OTHER.email,
      id: expect.any(String),
    });
  });

  it("accepts the token on admin routes; rejects a missing or bad token", async () => {
    const token = await loginToken(OTHER.email, OTHER.password);
    expect(
      (
        await api()
          .get("/api/v1/admin/stats/dashboard")
          .set("Authorization", `Bearer ${token}`)
      ).status,
    ).toBe(200);
    expect((await api().get("/api/v1/admin/stats/dashboard")).status).toBe(401);
    expect(
      (
        await api()
          .get("/api/v1/admin/stats/dashboard")
          .set("Authorization", "Bearer not-a-jwt")
      ).status,
    ).toBe(401);
  });

  it("rejects the token of an admin who has been deactivated, and their login", async () => {
    const creds = {
      email: "leaver@example.com",
      password: "local-test-password-3",
    };
    const created = await createAdmin(creds);
    const token = await loginToken(creds.email, creds.password);
    await AdminModel.updateOne({ _id: created._id }, { isActive: false });
    expect(
      (
        await api()
          .get("/api/v1/admin/stats/dashboard")
          .set("Authorization", `Bearer ${token}`)
      ).status,
    ).toBe(401);
    const relogin = await api()
      .post("/api/v1/admin/login")
      .set("X-Forwarded-For", freshIp())
      .send(creds);
    expect(relogin.status).toBe(401);
  });
});

describe("error responses", () => {
  it("hides internal error details behind a generic 500", async () => {
    const token = await loginToken(OTHER.email, OTHER.password);
    const spy = vi
      .spyOn(BookingModel, "aggregate")
      .mockRejectedValueOnce(new Error("secret driver detail"));
    const res = await api()
      .get(`/api/v1/bookings/getbooking/${new mongoose.Types.ObjectId()}`)
      .set("Authorization", `Bearer ${token}`);
    spy.mockRestore();
    expect(res.status).toBe(500);
    expect(res.body).toEqual({
      success: false,
      error: { code: "INTERNAL_ERROR", message: GENERIC_500, status: 500 },
    });
    expect(res.text).not.toContain("secret driver detail");
  });

  it("returns 400 for an invalid booking id", async () => {
    const token = await loginToken(OTHER.email, OTHER.password);
    const res = await api()
      .get("/api/v1/bookings/getbooking/not-an-id")
      .set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(400);
    expect(res.body.error.message).toBe("Invalid booking id");
  });

  it("rejects a body over 100 KB with 413", async () => {
    const res = await api()
      .post("/api/v1/admin/login")
      .set("X-Forwarded-For", freshIp())
      .send({ email: "a@b.co", password: "x".repeat(200 * 1024) });
    expect(res.status).toBe(413);
  });

  it("rejects malformed JSON with 400, not 500", async () => {
    const res = await api()
      .post("/api/v1/admin/login")
      .set("X-Forwarded-For", freshIp())
      .set("Content-Type", "application/json")
      .send("{not json");
    expect(res.status).toBe(400);
  });
});

describe("rate limits", () => {
  it("locks an email+IP after 5 failed logins, without locking other admins", async () => {
    const ip = freshIp();
    const statuses: number[] = [];
    let last;
    for (let i = 0; i < 6; i++) {
      last = await api()
        .post("/api/v1/admin/login")
        .set("X-Forwarded-For", ip)
        .send({ email: ADMIN.email, password: "wrong-password" });
      statuses.push(last.status);
    }
    expect(statuses).toEqual([401, 401, 401, 401, 401, 429]);
    expect(last!.body.error.code).toBe("RATE_LIMITED");
    expect(last!.headers).toHaveProperty("ratelimit");
    const other = await api()
      .post("/api/v1/admin/login")
      .set("X-Forwarded-For", ip)
      .send(OTHER);
    expect(other.status).toBe(200);
  });

  it("ignores a forwarded visitor IP without the right proxy secret", async () => {
    const ip = freshIp();
    const date = inDays(3);
    const statuses: number[] = [];
    for (let i = 0; i < 61; i++) {
      const res = await api()
        .get(`/api/v1/availability?date=${date}`)
        .set("X-Forwarded-For", ip)
        .set("x-client-ip", `203.0.113.${i}`)
        .set("x-proxy-secret", "wrong-secret");
      statuses.push(res.status);
    }
    // All 61 counted against the one real address: the 61st is limited.
    expect(statuses.slice(0, 60).every((s) => s === 200)).toBe(true);
    expect(statuses[60]).toBe(429);

    // A visitor forwarded by the real proxy has their own counter.
    const visitor = await api()
      .get(`/api/v1/availability?date=${date}`)
      .set("X-Forwarded-For", ip)
      .set("x-client-ip", "203.0.113.7")
      .set("x-proxy-secret", "test-proxy-secret");
    expect(visitor.status).toBe(200);
  });

  it("allows 10 booking attempts per hour per visitor", async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 11; i++) {
      const res = await api()
        .post("/api/v1/bookings")
        .set("X-Forwarded-For", freshIp())
        .set("x-client-ip", "203.0.113.50")
        .set("x-proxy-secret", "test-proxy-secret")
        .send({});
      statuses.push(res.status);
    }
    expect(statuses.slice(0, 10).every((s) => s === 422)).toBe(true);
    expect(statuses[10]).toBe(429);
  });

  it("answers 403 CAPTCHA_FAILED when the bot check fails", async () => {
    vi.mocked(verifyCaptcha).mockResolvedValueOnce(false);
    const res = await api()
      .post("/api/v1/bookings")
      .set("X-Forwarded-For", freshIp())
      .send({
        date: inDays(3),
        startTime: "10:00",
        name: "Bot",
        mobile: "9876500000",
        captchaToken: "t",
      });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("CAPTCHA_FAILED");
  });
});
