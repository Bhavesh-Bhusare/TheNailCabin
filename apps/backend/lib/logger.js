import pino from "pino";

const isProduction = process.env.NODE_ENV === "production";
const isTest = process.env.NODE_ENV === "test" || process.env.VITEST === "true";

// Structured JSON logs on stdout: Vercel collects stdout, so nothing is
// written to disk. Locally the output is made readable with pino-pretty.
export const logger = pino({
  level:
    process.env.LOG_LEVEL ||
    (isTest ? "silent" : isProduction ? "info" : "debug"),
  redact: {
    paths: [
      "req.headers.authorization",
      "req.headers.cookie",
      'req.headers["x-proxy-secret"]',
      "password",
      "*.password",
      "captchaToken",
      "*.captchaToken",
    ],
    censor: "[redacted]",
  },
  ...(isProduction || isTest
    ? {}
    : {
        transport: {
          target: "pino-pretty",
          options: { colorize: true, translateTime: "SYS:HH:MM:ss" },
        },
      }),
});
