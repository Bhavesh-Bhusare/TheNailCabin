import express from "express";
import { registerAdmin, loginAdmin } from "../controllers/admin.controller.js";
import { requireAdmin } from "../middlewares/adminAuth.middleware.js";
import {
  getDashboardStats,
  getEarningsTrend,
} from "../controllers/stats.controller.js";
import { getAllCustomers } from "../controllers/customer.controller.js";

const router = express.Router();

router.post("/register", registerAdmin);
router.post("/login", loginAdmin);

router.get("/stats/dashboard", requireAdmin, getDashboardStats);
router.get("/stats/earnings", requireAdmin, getEarningsTrend);

router.get("/customers/get-all-customers", requireAdmin, getAllCustomers);

// Example protected route
// router.get("/me", requireAdmin, (req, res) => {
//   res.send({ admin: req.admin });
// });

export default router;
