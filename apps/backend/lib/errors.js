import httpErrors from "http-errors";
import { ERROR_CODES } from "@nail-cabin/shared";

/** 403 with a specific code, so clients can tell a bot check from a permission error. */
export function captchaFailed() {
  const error = httpErrors.Forbidden(
    "Bot verification failed. Please refresh the page and try again.",
  );
  error.errorCode = ERROR_CODES.CAPTCHA_FAILED;
  return error;
}
