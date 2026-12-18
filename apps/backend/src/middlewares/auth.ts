import type { RequestHandler } from "express";
import { unauthorized } from "../lib/errors.js";
import { AdminModel } from "../models/Admin.js";
import { verifyToken } from "../services/auth.js";

export const requireAdmin: RequestHandler = (req, _res, next) => {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer "))
    return next(unauthorized("Token missing"));

  let decoded: { adminId: string };
  try {
    decoded = verifyToken(header.slice("Bearer ".length).trim());
  } catch {
    return next(unauthorized());
  }

  // A valid signature is not enough: the admin must still exist and be active,
  // so deleting or deactivating an account revokes its tokens immediately.
  AdminModel.findById(decoded.adminId)
    .select("_id email isActive")
    .lean()
    .then((admin) => {
      if (!admin || admin.isActive === false) return next(unauthorized());
      req.admin = { adminId: String(admin._id), email: admin.email };
      next();
    }, next);
};
