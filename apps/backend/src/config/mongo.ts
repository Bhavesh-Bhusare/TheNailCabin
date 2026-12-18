import mongoose from "mongoose";
import { logger } from "../lib/logger.js";

// Wrap any `$`-prefixed keys that reach a query filter in `$eq`, so request
// data can never inject query operators. Code that needs a real operator in a
// filter built from user input must wrap it with `mongoose.trusted()`.
mongoose.set("sanitizeFilter", true);

// Production indexes are created by scripts/migrate-to-computed-slots.ts, after
// it has checked existing data; the app never builds them on startup there.
const isDeployed =
  Boolean(process.env.VERCEL) || process.env.NODE_ENV === "production";
mongoose.set("autoIndex", !isDeployed);

// One connection per process. On Vercel a warm function reuses the module, so
// the cached promise also prevents a new connection on every request.
let connectionPromise: Promise<typeof mongoose> | null = null;

export function mongoConnection(): Promise<typeof mongoose> {
  if (!connectionPromise) {
    const uri = process.env.MONGO_URI;
    if (!uri) throw new Error("MONGO_URI is not set");

    logger.info("Connecting to MongoDB");
    connectionPromise = mongoose
      .connect(uri, {
        user: process.env.MONGO_USER || undefined,
        pass: process.env.MONGO_PASS || undefined,
        retryWrites: true,
        w: "majority",
        serverSelectionTimeoutMS: 10_000,
      })
      .then((connection) => {
        logger.info("MongoDB connected");
        return connection;
      })
      .catch((error: unknown) => {
        // Allow a later request to retry instead of caching the failure.
        connectionPromise = null;
        logger.error({ err: error }, "MongoDB connection failed");
        throw error;
      });
  }
  return connectionPromise;
}

export async function mongoDisconnect(): Promise<void> {
  connectionPromise = null;
  await mongoose.disconnect();
}
