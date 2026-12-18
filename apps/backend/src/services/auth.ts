import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import type { AdminLoginResult } from "@nail-cabin/shared";
import { unauthorized } from "../lib/errors.js";
import { AdminModel } from "../models/Admin.js";

export const TOKEN_TTL_SECONDS = 5 * 60 * 60;

function secret(): string {
  const value = process.env.JWT_SECRET;
  if (!value) throw new Error("JWT_SECRET is not set");
  return value;
}

export async function login(
  email: string,
  password: string,
): Promise<AdminLoginResult> {
  const admin = await AdminModel.findOne({ email });
  // Same message whether the email or the password is wrong.
  if (
    !admin ||
    !(await bcrypt.compare(password, admin.password)) ||
    admin.isActive === false
  )
    throw unauthorized("Invalid credentials");

  const token = jwt.sign(
    { adminId: String(admin._id), email: admin.email },
    secret(),
    {
      expiresIn: TOKEN_TTL_SECONDS,
    },
  );
  return {
    token,
    expiresIn: TOKEN_TTL_SECONDS,
    expiresAt: Date.now() + TOKEN_TTL_SECONDS * 1000,
    admin: { id: String(admin._id), name: admin.name, email: admin.email },
  };
}

export function verifyToken(token: string): { adminId: string; email: string } {
  return jwt.verify(token, secret()) as { adminId: string; email: string };
}
