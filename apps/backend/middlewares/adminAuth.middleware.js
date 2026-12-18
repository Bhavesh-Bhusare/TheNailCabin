import httpErrors from "http-errors";
import jwt from "jsonwebtoken";
import AdminModel from "../models/Admin.model.js";

export async function requireAdmin(req, res, next) {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith("Bearer "))
    return next(httpErrors.Unauthorized("Token missing"));

  let decoded;
  try {
    decoded = jwt.verify(
      auth.slice("Bearer ".length).trim(),
      process.env.JWT_SECRET,
    );
  } catch {
    return next(httpErrors.Unauthorized("Invalid or expired token"));
  }

  try {
    // A valid signature is not enough: the admin must still exist and be active,
    // so deleting or deactivating an account revokes its tokens immediately.
    const admin = await AdminModel.findById(decoded.adminId)
      .select("_id email isActive")
      .lean();

    if (!admin || admin.isActive === false)
      return next(httpErrors.Unauthorized("Invalid or expired token"));

    req.admin = { adminId: String(admin._id), email: admin.email };
    next();
  } catch (error) {
    next(error);
  }
}
