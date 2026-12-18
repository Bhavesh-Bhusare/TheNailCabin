import bcrypt from "bcryptjs";
import request from "supertest";
import app from "../app.js";
import AdminModel from "../models/Admin.model.js";

export const api = () => request(app);

/** Requests from a distinct client address, so rate-limit counters don't mix. */
let nextIp = 1;
export const freshIp = () => `198.51.100.${nextIp++}`;

export async function createAdmin({ email, password, isActive = true }) {
  return AdminModel.create({
    name: "Test Admin",
    email,
    password: await bcrypt.hash(password, 4),
    isActive,
  });
}

export async function loginToken(email, password) {
  const res = await api()
    .post("/api/v1/admin/login")
    .set("X-Forwarded-For", freshIp())
    .send({ email, password });
  return res.body.data.token;
}
