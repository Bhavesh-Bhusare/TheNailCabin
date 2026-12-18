import bcrypt from "bcryptjs";
import httpErrors from "http-errors";
import AdminModel from "../models/Admin.model.js";
import { generateToken } from "../services/jwt.service.js";
import { ok } from "@nail-cabin/shared";

// Login
export async function loginAdmin(req, res, next) {
  try {
    const { email, password } = req.body;

    if (!email || !password) throw httpErrors.BadRequest("Missing credentials");

    const admin = await AdminModel.findOne({ email });
    if (!admin) throw httpErrors.Unauthorized("Invalid credentials");

    const valid = await bcrypt.compare(password, admin.password);
    if (!valid) throw httpErrors.Unauthorized("Invalid credentials");

    // ⏱️ 5 hours expiry
    const expiresInSeconds = 5 * 60 * 60; // 18000 seconds
    const expiresAt = Date.now() + expiresInSeconds * 1000;

    const token = generateToken(admin);

    res.send(
      ok({
        token,
        expiresIn: expiresInSeconds,
        expiresAt,
        admin: { id: admin._id, name: admin.name, email: admin.email },
      }),
    );
  } catch (error) {
    next(error);
  }
}
