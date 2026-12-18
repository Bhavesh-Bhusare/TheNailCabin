// One response shape for every endpoint:
//   success: { success: true,  data }
//   failure: { success: false, error: { code, message, status } }
import type { BookingStatus, SlotStatus } from "./constants.js";

export const ERROR_CODES = Object.freeze({
  BAD_REQUEST: "BAD_REQUEST",
  VALIDATION_ERROR: "VALIDATION_ERROR",
  UNAUTHORIZED: "UNAUTHORIZED",
  FORBIDDEN: "FORBIDDEN",
  CAPTCHA_FAILED: "CAPTCHA_FAILED",
  NOT_FOUND: "NOT_FOUND",
  CONFLICT: "CONFLICT",
  SLOT_TAKEN: "SLOT_TAKEN",
  SLOT_UNAVAILABLE: "SLOT_UNAVAILABLE",
  DATE_OUT_OF_RANGE: "DATE_OUT_OF_RANGE",
  BOOKING_LIMIT: "BOOKING_LIMIT",
  CANCEL_CUTOFF_PASSED: "CANCEL_CUTOFF_PASSED",
  INVALID_STATUS_CHANGE: "INVALID_STATUS_CHANGE",
  PAYMENT_REQUIRED: "PAYMENT_REQUIRED",
  PAYLOAD_TOO_LARGE: "PAYLOAD_TOO_LARGE",
  UNSUPPORTED_MEDIA_TYPE: "UNSUPPORTED_MEDIA_TYPE",
  RATE_LIMITED: "RATE_LIMITED",
  INTERNAL_ERROR: "INTERNAL_ERROR",
  SERVICE_UNAVAILABLE: "SERVICE_UNAVAILABLE",
});
export type ErrorCode = (typeof ERROR_CODES)[keyof typeof ERROR_CODES];

const CODE_BY_STATUS: Record<number, ErrorCode> = {
  400: ERROR_CODES.BAD_REQUEST,
  401: ERROR_CODES.UNAUTHORIZED,
  403: ERROR_CODES.FORBIDDEN,
  404: ERROR_CODES.NOT_FOUND,
  409: ERROR_CODES.CONFLICT,
  413: ERROR_CODES.PAYLOAD_TOO_LARGE,
  415: ERROR_CODES.UNSUPPORTED_MEDIA_TYPE,
  422: ERROR_CODES.VALIDATION_ERROR,
  429: ERROR_CODES.RATE_LIMITED,
  502: ERROR_CODES.SERVICE_UNAVAILABLE,
  503: ERROR_CODES.SERVICE_UNAVAILABLE,
};

export function errorCodeForStatus(status: number): ErrorCode {
  return (
    CODE_BY_STATUS[status] ??
    (status >= 500 ? ERROR_CODES.INTERNAL_ERROR : ERROR_CODES.BAD_REQUEST)
  );
}

export interface ApiSuccess<T> {
  success: true;
  data: T;
}
export interface ApiFailure {
  success: false;
  error: { code: ErrorCode | (string & {}); message: string; status: number };
}
export type ApiResponse<T> = ApiSuccess<T> | ApiFailure;

export function ok<T>(data: T): ApiSuccess<T> {
  return { success: true, data };
}

export function fail(
  status: number,
  message: string,
  code?: string,
): ApiFailure {
  return {
    success: false,
    error: { code: code ?? errorCodeForStatus(status), message, status },
  };
}

/**
 * Error message from any response body the API has ever sent: the current
 * shape, the Phase 0 shape `{ error: { status, message } }` and the older
 * `{ success: false, message }`. Lets clients deploy before or after the API.
 */
export function getErrorMessage(body: unknown, fallback: string): string {
  if (body && typeof body === "object") {
    const b = body as {
      success?: unknown;
      message?: unknown;
      error?: { message?: unknown };
    };
    if (typeof b.error?.message === "string") return b.error.message;
    if (typeof b.message === "string" && b.success === false) return b.message;
  }
  return fallback;
}

/** The error code from a failure body, if any. */
export function getErrorCode(body: unknown): string | undefined {
  const code = (body as { error?: { code?: unknown } } | null)?.error?.code;
  return typeof code === "string" ? code : undefined;
}

/* ------------------------------ API payloads ------------------------------ */

export interface AvailabilitySlot {
  startTime: string;
  endTime: string;
  status: SlotStatus;
}

export interface Availability {
  date: string;
  timezone: string;
  closed: boolean;
  /** Why the day has no bookable slots, when it is closed or blocked. */
  reason?: string;
  slots: AvailabilitySlot[];
}

export interface CreateBookingResult {
  bookingId: string;
  reference: string;
  manageUrl: string;
  date: string;
  startTime: string;
  endTime: string;
}

export interface ManageBookingView {
  reference: string;
  date: string;
  startTime: string;
  endTime: string;
  status: BookingStatus;
  customerName: string;
  canCancel: boolean;
  canReschedule: boolean;
  /** Until when the customer may still cancel or reschedule (ISO instant). */
  changeDeadline: string;
}

export interface ServiceView {
  _id: string;
  name: string;
  description?: string;
  priceFrom: number;
  priceTo?: number;
  imageUrl?: string;
}

export interface AdminLoginResult {
  token: string;
  expiresIn: number;
  expiresAt: number;
  admin: { id: string; name: string; email: string };
}

/** Legacy shape of POST /api/v1/bookings/get-available-slots (removed in Phase 3). */
export interface LegacyDailySlots {
  _id: string;
  date: string;
  slots: {
    _id: string;
    startTime: string;
    endTime: string;
    isAvailable: boolean;
  }[];
}
