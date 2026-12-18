import { logger } from "../lib/logger.js";

const DEFAULT_HOSTNAMES = [
  "the-nail-cabin.vercel.app",
  "localhost",
  "127.0.0.1",
];
const MIN_SCORE = 0.5;

function allowedHostnames(): string[] {
  const configured = process.env.RECAPTCHA_ALLOWED_HOSTNAMES?.split(",")
    .map((h) => h.trim())
    .filter(Boolean);
  return configured?.length ? configured : DEFAULT_HOSTNAMES;
}

interface SiteVerifyResponse {
  success?: boolean;
  score?: number;
  action?: string;
  hostname?: string;
  "error-codes"?: string[];
}

/**
 * Verifies a reCAPTCHA v3 token with Google: it must be valid, score at least
 * 0.5, come from the expected action and from one of our own hostnames.
 */
export async function verifyCaptcha(
  token: string | undefined,
  expectedAction: string,
): Promise<boolean> {
  if (!token) return false;
  try {
    const response = await fetch(
      "https://www.google.com/recaptcha/api/siteverify",
      {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          secret: process.env.RECAPTCHA_SECRET_KEY ?? "",
          response: token,
        }),
        signal: AbortSignal.timeout(5000),
      },
    );
    const result = (await response.json()) as SiteVerifyResponse;
    const passed =
      result.success === true &&
      (result.score ?? 0) >= MIN_SCORE &&
      result.action === expectedAction &&
      allowedHostnames().includes(result.hostname ?? "");
    if (!passed) {
      // Never log the secret or the token; Google's verdict is enough to tell
      // a key mismatch from a low score or a wrong hostname.
      logger.warn(
        {
          score: result.score,
          action: result.action,
          expectedAction,
          hostname: result.hostname,
          errorCodes: result["error-codes"],
        },
        "reCAPTCHA verification failed",
      );
    }
    return passed;
  } catch (err) {
    logger.error({ err }, "reCAPTCHA verification request failed");
    return false;
  }
}
