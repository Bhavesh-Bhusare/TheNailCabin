import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    globalSetup: ["./tests/global-setup.ts"],
    setupFiles: ["./tests/setup.ts"],
    // Files share one in-memory MongoDB, so run them one after another.
    fileParallelism: false,
    testTimeout: 20_000,
    hookTimeout: 120_000, // the first run downloads a MongoDB binary
    env: {
      NODE_ENV: "test",
      JWT_SECRET: "test-jwt-secret",
      PROXY_SHARED_SECRET: "test-proxy-secret",
      RECAPTCHA_SECRET_KEY: "test-recaptcha-secret",
      PUBLIC_SITE_URL: "https://site.test",
    },
  },
});
