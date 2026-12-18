import { Router } from "express";
import { loginSchema, ok } from "@nail-cabin/shared";
import { asyncHandler } from "../lib/asyncHandler.js";
import { requireAdmin } from "../middlewares/auth.js";
import { loginLimiter } from "../middlewares/rateLimit.js";
import { validateBody } from "../middlewares/validate.js";
import { listCustomers } from "../services/adminQueries.js";
import { login } from "../services/auth.js";
import { dashboardStats, earningsTrend } from "../services/stats.js";

const router = Router();

// Admins are created only with `npm run create-admin`.
// Validation runs first so the limiter key is always a plain string email.
router.post(
  "/login",
  validateBody(loginSchema),
  loginLimiter,
  asyncHandler(async (req, res) => {
    const { email, password } = req.body as { email: string; password: string };
    res.send(ok(await login(email, password)));
  }),
);

router.get(
  "/stats/dashboard",
  requireAdmin,
  asyncHandler(async (_req, res) => res.send(ok(await dashboardStats()))),
);

router.get(
  "/stats/earnings",
  requireAdmin,
  asyncHandler(async (req, res) =>
    res.send(ok(await earningsTrend(req.query as Record<string, string>))),
  ),
);

router.get(
  "/customers/get-all-customers",
  requireAdmin,
  asyncHandler(async (_req, res) => res.send(ok(await listCustomers()))),
);

export default router;
