import compression from "compression";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import { pinoHttp } from "pino-http";
import { logger } from "./lib/logger.js";
import { ensureDb } from "./middlewares/dbConnect.js";
import { errorHandler, notFoundHandler } from "./middlewares/error.js";
import adminRoutes from "./routes/admin.js";
import bookingRoutes from "./routes/bookings.js";
import publicRoutes from "./routes/public.js";

const app = express();

app.disable("x-powered-by");
app.use(helmet());
app.use(compression({ level: 6, threshold: 5000 }));

// Payloads are small JSON objects; anything larger is rejected with 413.
app.use(express.json({ limit: "100kb" }));
app.use(express.urlencoded({ extended: true, limit: "100kb" }));

app.use(cors({ credentials: true, origin: ["*"] }));
// Exactly one proxy hop (Vercel's edge) sits in front of the app. `true`
// would trust any client-supplied X-Forwarded-For value.
app.set("trust proxy", 1);

// One JSON log line per request, to stdout.
app.use(
  pinoHttp({
    logger,
    autoLogging: { ignore: (req) => req.method === "OPTIONS" },
    customLogLevel: (_req, res, err) =>
      err || res.statusCode >= 500
        ? "error"
        : res.statusCode >= 400
          ? "warn"
          : "info",
    serializers: {
      req: (req: { method: string; url: string }) => ({
        method: req.method,
        url: req.url.replace(/manage\/[^/?]+/, "manage/[token]"),
      }),
      res: (res: { statusCode: number }) => ({ statusCode: res.statusCode }),
    },
  }),
);

app.use("/api", ensureDb);
// Public routes first: /api/v1/bookings/manage/... must not reach the admin
// `/:bookingId` routes.
app.use("/api/v1", publicRoutes);
app.use("/api/v1/bookings", bookingRoutes);
app.use("/api/v1/admin", adminRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
