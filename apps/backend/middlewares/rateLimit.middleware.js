import crypto from "node:crypto";
import mongoose from "mongoose";
import { rateLimit, ipKeyGenerator } from "express-rate-limit";
import { fail } from "@nail-cabin/shared";

const CLIENT_IP_HEADER = "x-client-ip";
const PROXY_SECRET_HEADER = "x-proxy-secret";

function sha256(value) {
  return crypto.createHash("sha256").update(String(value)).digest();
}

function hasValidProxySecret(req) {
  const expected = process.env.PROXY_SHARED_SECRET;
  const received = req.headers[PROXY_SECRET_HEADER];
  if (!expected || typeof received !== "string") return false;
  return crypto.timingSafeEqual(sha256(expected), sha256(received));
}

/**
 * The visitor's IP address.
 *
 * Customers reach this API through the Frontend's Next.js proxy, so `req.ip`
 * is the proxy server's address for all of them. The proxy forwards the real
 * visitor IP in `x-client-ip` together with a shared secret; the header is
 * trusted only when that secret matches. Everyone else gets `req.ip`
 * (`trust proxy` = 1, i.e. the address Vercel's edge saw).
 */
export function clientIp(req) {
  const forwarded = req.headers[CLIENT_IP_HEADER];
  if (typeof forwarded === "string" && forwarded && hasValidProxySecret(req)) {
    return forwarded.trim();
  }
  return req.ip;
}

/**
 * express-rate-limit store backed by MongoDB, so every serverless instance
 * shares the same counters. Documents expire through a TTL index.
 */
class MongoRateLimitStore {
  constructor(collectionName = "rate_limits") {
    this.collectionName = collectionName;
    this.localKeys = false;
  }

  init(options) {
    this.windowMs = options.windowMs;
  }

  get collection() {
    return mongoose.connection.collection(this.collectionName);
  }

  async ensureIndex() {
    if (!this.indexPromise) {
      this.indexPromise = this.collection
        .createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 })
        .catch((error) => {
          this.indexPromise = undefined;
          throw error;
        });
    }
    return this.indexPromise;
  }

  async increment(key) {
    await this.ensureIndex();
    const now = new Date();
    const windowEnd = new Date(now.getTime() + this.windowMs);
    const expired = {
      $or: [
        { $eq: [{ $type: "$expiresAt" }, "missing"] },
        { $lte: ["$expiresAt", now] },
      ],
    };

    // One atomic update: start a new window if the old one expired,
    // otherwise add a hit to the current window.
    const doc = await this.collection.findOneAndUpdate(
      { _id: key },
      [
        {
          $set: {
            hits: { $cond: [expired, 1, { $add: ["$hits", 1] }] },
            expiresAt: { $cond: [expired, windowEnd, "$expiresAt"] },
          },
        },
      ],
      { upsert: true, returnDocument: "after", includeResultMetadata: false },
    );

    return { totalHits: doc.hits, resetTime: doc.expiresAt };
  }

  async decrement(key) {
    await this.collection.updateOne(
      { _id: key, hits: { $gt: 0 } },
      { $inc: { hits: -1 } },
    );
  }

  async resetKey(key) {
    await this.collection.deleteOne({ _id: key });
  }
}

function limiter({
  name,
  windowMs,
  limit,
  key,
  skipSuccessfulRequests = false,
}) {
  return rateLimit({
    windowMs,
    limit,
    skipSuccessfulRequests,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    // A database hiccup must not take bookings down: fail open.
    passOnStoreError: true,
    store: new MongoRateLimitStore(),
    keyGenerator: (req) => `${name}:${key(req)}`,
    handler: (req, res) => {
      res
        .status(429)
        .send(
          fail(429, "Too many requests. Please wait a little and try again."),
        );
    },
  });
}

const ipKey = (req) => ipKeyGenerator(clientIp(req));

// 5 failed logins per 15 minutes per email + IP (successful logins don't count).
export const loginLimiter = limiter({
  name: "login",
  windowMs: 15 * 60 * 1000,
  limit: 5,
  skipSuccessfulRequests: true,
  key: (req) => `${String(req.body?.email ?? "").toLowerCase()}|${ipKey(req)}`,
});

// 10 booking attempts per hour per IP.
export const createBookingLimiter = limiter({
  name: "create-booking",
  windowMs: 60 * 60 * 1000,
  limit: 10,
  key: ipKey,
});

// 60 availability lookups per minute per IP.
export const availabilityLimiter = limiter({
  name: "availability",
  windowMs: 60 * 1000,
  limit: 60,
  key: ipKey,
});
