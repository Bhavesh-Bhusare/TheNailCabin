import { mongoConnection } from "./config/mongo.js";
await mongoConnection();

import cors from "cors";
import morgan from "morgan";
import helmet from "helmet";
import express from "express";
import compression from "compression";
import connectTimeout from "connect-timeout";

import fs from "fs";

import bookingRoutes from "./routes/booking.routes.js";
import adminRoutes from "./routes/admin.routes.js";
import {
  notFoundHandler,
  commonErrorHandler,
} from "./middlewares/error.middlerware.js";

const app = express();

// Core Middlewares
app.use(helmet());
app.use(
  compression({
    level: 6,
    threshold: 5000,
    filter: (req, res) =>
      req.headers["request-no-compression"]
        ? false
        : compression.filter(req, res),
  })
);

// Payloads are small JSON objects; anything larger is rejected with 413.
app.use(express.json({ limit: "100kb" }));
app.use(express.urlencoded({ extended: true, limit: "100kb" }));

app.use(cors({ credentials: true, origin: ["*"] }));
// Exactly one proxy hop (Vercel's edge) sits in front of the app. `true`
// would trust any client-supplied X-Forwarded-For value.
app.set("trust proxy", 1);

// Logging
if (process.env.NODE_ENV !== "production") {
  app.use(morgan("dev"));
}

app.use(
  morgan("combined", {
    stream: fs.createWriteStream("/logs", { flags: "a" }),
  })
);

// Routes
app.use("/api/v1/bookings", connectTimeout("10s"), bookingRoutes);
app.use("/api/v1/admin", connectTimeout("10s"), adminRoutes);

// Error Handling
app.use(notFoundHandler);
app.use(commonErrorHandler);

export default app;
