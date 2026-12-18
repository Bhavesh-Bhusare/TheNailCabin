import crypto from "node:crypto";
import type { Request } from "express";
import mongoose from "mongoose";
import {
  ipKeyGenerator,
  rateLimit,
  type Options,
  type Store,
  type ClientRateLimitInfo,
} from "express-rate-limit";
import { fail } from "@nail-cabin/shared";

const CLIENT_IP_HEADER = "x-client-ip";
const PROXY_SECRET_HEADER = "x-proxy-secret";

const sha256 = (value: string) =>
  crypto.createHash("sha256").update(value).digest();

function hasValidProxySecret(req: Request): boolean {
  const expected = process.env.PROXY_SHARED_SECRET;
  const received = req.headers[PROXY_SECRET_HEADER];
  if (!expected || typeof received !== "string") return false;
  return crypto.timingSafeEqual(sha256(expected), sha256(received));
}

/**
 * The visitor's IP address. Customers reach the API through the public site's
 * proxy, which forwards the real visitor IP in `x-client-ip` with a shared
 * secret; the header is trusted only when the secret matches. Everyone else
 * gets `req.ip` (`trust proxy` = 1: the address Vercel's edge saw).
 */
export function clientIp(req: Request): string {
  const forwarded = req.headers[CLIENT_IP_HEADER];
  if (typeof forwarded === "string" && forwarded && hasValidProxySecret(req))
    return forwarded.trim();
  return req.ip ?? "unknown";
}

type RateDoc = { _id: string; hits: number; expiresAt: Date };

/** Counters in MongoDB, shared by every serverless instance; expired through a TTL index. */
class MongoRateLimitStore implements Store {
  localKeys = false;
  private windowMs = 60_000;
  private indexPromise?: Promise<string>;

  init(options: Options): void {
    this.windowMs = options.windowMs;
  }

  private get collection() {
    return mongoose.connection.collection<RateDoc>("rate_limits");
  }

  private ensureIndex() {
    this.indexPromise ??= this.collection
      .createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 })
      .catch((error) => {
        this.indexPromise = undefined;
        throw error;
      });
    return this.indexPromise;
  }

  async increment(key: string): Promise<ClientRateLimitInfo> {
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
    return {
      totalHits: doc?.hits ?? 1,
      resetTime: doc?.expiresAt ?? windowEnd,
    };
  }

  async decrement(key: string): Promise<void> {
    await this.collection.updateOne(
      { _id: key, hits: { $gt: 0 } },
      { $inc: { hits: -1 } },
    );
  }

  async resetKey(key: string): Promise<void> {
    await this.collection.deleteOne({ _id: key });
  }
}

function limiter(config: {
  name: string;
  windowMs: number;
  limit: number;
  key: (req: Request) => string;
  skipSuccessfulRequests?: boolean;
}) {
  return rateLimit({
    windowMs: config.windowMs,
    limit: config.limit,
    skipSuccessfulRequests: config.skipSuccessfulRequests ?? false,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    // A database hiccup must not take bookings down: fail open.
    passOnStoreError: true,
    store: new MongoRateLimitStore(),
    keyGenerator: (req) => `${config.name}:${config.key(req)}`,
    handler: (_req, res) => {
      res
        .status(429)
        .send(
          fail(429, "Too many requests. Please wait a little and try again."),
        );
    },
  });
}

const ipKey = (req: Request) => ipKeyGenerator(clientIp(req));

/** 5 failed logins per 15 minutes per email + IP (successful logins don't count). */
export const loginLimiter = limiter({
  name: "login",
  windowMs: 15 * 60 * 1000,
  limit: 5,
  skipSuccessfulRequests: true,
  key: (req) => `${String(req.body?.email ?? "").toLowerCase()}|${ipKey(req)}`,
});

/** 10 booking attempts per hour per visitor (also covers cancel/reschedule). */
export const createBookingLimiter = limiter({
  name: "create-booking",
  windowMs: 60 * 60 * 1000,
  limit: 10,
  key: ipKey,
});

/** 60 availability / read requests per minute per visitor. */
export const availabilityLimiter = limiter({
  name: "availability",
  windowMs: 60 * 1000,
  limit: 60,
  key: ipKey,
});
