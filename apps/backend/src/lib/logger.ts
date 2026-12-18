import pino from "pino";

const isProduction = process.env.NODE_ENV === "production";
const isTest = process.env.NODE_ENV === "test" || process.env.VITEST === "true";
// Pretty output only for a developer's terminal. On Vercel (where NODE_ENV may
// be unset) and in CI the pino-pretty devDependency is not available.
const usePretty =
  !isProduction &&
  !isTest &&
  !process.env.VERCEL &&
  !process.env.CI &&
  Boolean(process.stdout.isTTY);

// Structured JSON logs on stdout: Vercel collects stdout, so nothing is
// written to disk. Locally the output is made readable with pino-pretty.
export const logger = pino({
  level:
    process.env.LOG_LEVEL || (isTest ? "silent" : usePretty ? "debug" : "info"),
  redact: {
    paths: [
      "req.headers.authorization",
      "req.headers.cookie",
      'req.headers["x-proxy-secret"]',
      "password",
      "*.password",
      "captchaToken",
      "*.captchaToken",
      "token",
    ],
    censor: "[redacted]",
  },
  ...(usePretty
    ? {
        transport: {
          target: "pino-pretty",
          options: { colorize: true, translateTime: "SYS:HH:MM:ss" },
        },
      }
    : {}),
});
