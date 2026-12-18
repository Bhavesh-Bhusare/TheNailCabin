import { afterAll, beforeAll, inject, vi } from "vitest";
import mongoose from "mongoose";

// Google's reCAPTCHA is never called from tests. Each test decides the verdict.
vi.mock("../services/captcha.service.js", () => ({
  verifyCaptcha: vi.fn(async () => false),
}));

beforeAll(async () => {
  process.env.MONGO_URI = inject("mongoUri");
  const { mongoConnection } = await import("../config/mongo.js");
  await mongoConnection();
  // Each test file starts from empty collections (indexes are kept).
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
  for (const collection of await mongoose.connection.db.collections()) {
    await collection.deleteMany({});
  }
});

afterAll(async () => {
  const { mongoDisconnect } = await import("../config/mongo.js");
  await mongoDisconnect();
});
