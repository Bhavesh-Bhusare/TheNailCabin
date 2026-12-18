import bcrypt from "bcryptjs";
import request from "supertest";
import { addDays, todayIST } from "@nail-cabin/shared";
import app from "../src/app.js";
import { AdminModel } from "../src/models/Admin.js";
import "../src/models/BlockedTime.js";
import "../src/models/Booking.js";
import "../src/models/Customer.js";
import "../src/models/Payment.js";
import "../src/models/ScheduleSettings.js";
import "../src/models/Service.js";

export const api = () => request(app);

/** Requests from a distinct client address, so rate-limit counters don't mix. */
let nextIp = 1;
export const freshIp = () =>
  `198.51.${Math.floor(nextIp / 250)}.${(nextIp++ % 250) + 1}`;

/** A date n days from today (IST). */
export const inDays = (n: number) => addDays(todayIST(), n);

let nextMobile = 9000000000;
export const freshMobile = () => String(nextMobile++);

export async function createAdmin(creds: {
  email: string;
  password: string;
  isActive?: boolean;
}) {
  return AdminModel.create({
    name: "Test Admin",
    email: creds.email,
    password: await bcrypt.hash(creds.password, 4),
    isActive: creds.isActive ?? true,
  });
}

export async function loginToken(
  email: string,
  password: string,
): Promise<string> {
  const res = await api()
    .post("/api/v1/admin/login")
    .set("X-Forwarded-For", freshIp())
    .send({ email, password });
  return res.body.data.token;
}

let adminToken: string | undefined;
/** A logged-in admin's token (created once per test file). */
export async function admin(): Promise<string> {
  if (!adminToken) {
    const creds = {
      email: `admin-${Date.now()}@example.com`,
      password: "local-test-password-0",
    };
    await createAdmin(creds);
    adminToken = await loginToken(creds.email, creds.password);
  }
  return adminToken;
}

export function book(body: Record<string, unknown>) {
  return api()
    .post("/api/v1/bookings")
    .set("X-Forwarded-For", freshIp())
    .send({
      name: "Test Customer",
      mobile: freshMobile(),
      captchaToken: "t",
      ...body,
    });
}
