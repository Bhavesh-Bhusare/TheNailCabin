import cors from "cors";
import pinoHttp from "pino-http";
import helmet from "helmet";
import express from "express";
import compression from "compression";

import { logger } from "./lib/logger.js";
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
  }),
);

// Payloads are small JSON objects; anything larger is rejected with 413.
app.use(express.json({ limit: "100kb" }));
app.use(express.urlencoded({ extended: true, limit: "100kb" }));

app.use(cors({ credentials: true, origin: ["*"] }));
// Exactly one proxy hop (Vercel's edge) sits in front of the app. `true`
// would trust any client-supplied X-Forwarded-For value.
app.set("trust proxy", 1);

// Request logging (one JSON line per request, to stdout)
app.use(
  pinoHttp({
    logger,
    autoLogging: { ignore: (req) => req.method === "OPTIONS" },
    customLogLevel: (req, res, err) =>
      err || res.statusCode >= 500
        ? "error"
        : res.statusCode >= 400
          ? "warn"
          : "info",
    serializers: {
      req: (req) => ({ method: req.method, url: req.url }),
      res: (res) => ({ statusCode: res.statusCode }),
    },
  }),
);

// Routes
app.use("/api/v1/bookings", bookingRoutes);
app.use("/api/v1/admin", adminRoutes);

// Error Handling
app.use(notFoundHandler);
app.use(commonErrorHandler);

export default app;
