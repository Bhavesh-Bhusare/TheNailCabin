import express from "express";
import { loginAdmin } from "../controllers/admin.controller.js";
import { requireAdmin } from "../middlewares/adminAuth.middleware.js";
import {
  getDashboardStats,
  getEarningsTrend,
} from "../controllers/stats.controller.js";
import { getAllCustomers } from "../controllers/customer.controller.js";

const router = express.Router();

// Admins are created only with `npm run create-admin` (scripts/create-admin.js).
router.post("/login", loginAdmin);

router.get("/stats/dashboard", requireAdmin, getDashboardStats);
router.get("/stats/earnings", requireAdmin, getEarningsTrend);

router.get("/customers/get-all-customers", requireAdmin, getAllCustomers);

// Example protected route
// router.get("/me", requireAdmin, (req, res) => {
//   res.send({ admin: req.admin });
// });

export default router;
