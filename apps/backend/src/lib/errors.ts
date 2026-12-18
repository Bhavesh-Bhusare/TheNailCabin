import {
  ERROR_CODES,
  errorCodeForStatus,
  type ErrorCode,
} from "@nail-cabin/shared";

/**
 * An error whose message is safe to show to the user. Anything else that
 * reaches the error handler becomes a generic 500.
 */
export class AppError extends Error {
  readonly status: number;
  readonly code: ErrorCode | string;
  readonly expose = true;

  constructor(status: number, message: string, code?: ErrorCode) {
    super(message);
    this.name = "AppError";
    this.status = status;
    this.code = code ?? errorCodeForStatus(status);
  }
}

export const badRequest = (message: string, code?: ErrorCode) =>
  new AppError(400, message, code);
export const unauthorized = (message = "Invalid or expired token") =>
  new AppError(401, message);
export const notFound = (message = "Not found") => new AppError(404, message);
export const conflict = (message: string, code?: ErrorCode) =>
  new AppError(409, message, code);

export const captchaFailed = () =>
  new AppError(
    403,
    "Bot verification failed. Please refresh the page and try again.",
    ERROR_CODES.CAPTCHA_FAILED,
  );

/** MongoDB duplicate-key error (E11000), optionally on a specific index. */
export function isDuplicateKey(error: unknown, indexName?: string): boolean {
  const e = error as { code?: number; message?: string } | null;
  if (e?.code !== 11000) return false;
  return indexName ? String(e.message).includes(indexName) : true;
}
