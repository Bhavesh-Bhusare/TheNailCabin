import { afterAll, beforeAll, inject, vi } from "vitest";
import mongoose from "mongoose";

// Google's reCAPTCHA is never called from tests; each test decides the verdict.
vi.mock("../src/services/captcha.js", () => ({
  verifyCaptcha: vi.fn(async () => true),
}));

beforeAll(async () => {
  process.env.MONGO_URI = inject("mongoUri");
  const { mongoConnection } = await import("../src/config/mongo.js");
  await mongoConnection();
  // Load every model, build its indexes, then start from empty collections.
  await import("./helpers.js");
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
  for (const collection of await mongoose.connection.db!.collections()) {
    await collection.deleteMany({});
  }
});

afterAll(async () => {
  const { mongoDisconnect } = await import("../src/config/mongo.js");
  await mongoDisconnect();
});
