import mongoose from "mongoose";
import { logger } from "../lib/logger.js";

// Wrap any `$`-prefixed keys that reach a query filter in `$eq`, so request
// data can never inject query operators. Code that needs a real operator in a
// filter must wrap it with `mongoose.trusted()`.
mongoose.set("sanitizeFilter", true);

// One connection per process. On Vercel a warm function reuses the module, so
// the cached promise also prevents a new connection on every request.
let connectionPromise = null;

export function mongoConnection() {
  if (!connectionPromise) {
    if (!process.env.MONGO_URI) throw new Error("MONGO_URI is not set");

    logger.info("Connecting to MongoDB");
    connectionPromise = mongoose
      .connect(process.env.MONGO_URI, {
        user: process.env.MONGO_USER || undefined,
        pass: process.env.MONGO_PASS || undefined,
        retryWrites: true,
        w: "majority",
      })
      .then((connection) => {
        logger.info("MongoDB connected");
        return connection;
      })
      .catch((error) => {
        // Allow a later request to retry instead of caching the failure.
        connectionPromise = null;
        logger.error({ err: error }, "MongoDB connection failed");
        throw error;
      });
  }
  return connectionPromise;
}

export async function mongoDisconnect() {
  connectionPromise = null;
  await mongoose.disconnect();
}
