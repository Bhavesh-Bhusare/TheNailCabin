// Hand-written types for the plain-JS package (it runs as-is in Node and in
// Next.js, with no build step). Keep in step with the .js files; `npm run
// typecheck` and the tests in api.test.js check both.

export declare const TIMEZONE: "Asia/Kolkata";

export declare const BOOKING_STATUSES: readonly [
  "confirmed",
  "cancelled",
  "completed",
];
export type BookingStatus = (typeof BOOKING_STATUSES)[number];

export declare const PAYMENT_MODES: readonly ["cash", "upi", "card"];
export type PaymentMode = (typeof PAYMENT_MODES)[number];

export declare const PAYMENT_STATUSES: readonly [
  "pending",
  "completed",
  "failed",
];
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export declare const INDIAN_MOBILE_REGEX: RegExp;
export declare const DATE_KEY_REGEX: RegExp;
export declare const OBJECT_ID_REGEX: RegExp;
export declare const CUSTOMER_NAME: Readonly<{ min: 2; max: 50 }>;
export declare const MESSAGES: Readonly<{
  mobileInvalid: string;
  nameLength: string;
  dateInvalid: string;
}>;

export declare const ERROR_CODES: Readonly<{
  BAD_REQUEST: "BAD_REQUEST";
  VALIDATION_ERROR: "VALIDATION_ERROR";
  UNAUTHORIZED: "UNAUTHORIZED";
  FORBIDDEN: "FORBIDDEN";
  CAPTCHA_FAILED: "CAPTCHA_FAILED";
  NOT_FOUND: "NOT_FOUND";
  CONFLICT: "CONFLICT";
  PAYLOAD_TOO_LARGE: "PAYLOAD_TOO_LARGE";
  UNSUPPORTED_MEDIA_TYPE: "UNSUPPORTED_MEDIA_TYPE";
  RATE_LIMITED: "RATE_LIMITED";
  INTERNAL_ERROR: "INTERNAL_ERROR";
  SERVICE_UNAVAILABLE: "SERVICE_UNAVAILABLE";
}>;
export type ErrorCode = (typeof ERROR_CODES)[keyof typeof ERROR_CODES];

export interface ApiSuccess<T> {
  success: true;
  data: T;
}
export interface ApiFailure {
  success: false;
  error: { code: ErrorCode | (string & {}); message: string; status: number };
}
export type ApiResponse<T> = ApiSuccess<T> | ApiFailure;

export declare function errorCodeForStatus(status: number): ErrorCode;
export declare function ok<T>(data: T): ApiSuccess<T>;
export declare function fail(
  status: number,
  message: string,
  code?: string,
): ApiFailure;
export declare function getErrorMessage(
  body: unknown,
  fallback: string,
): string;

/* ----------------------------- API payloads ----------------------------- */

export interface Slot {
  _id: string;
  startTime: string;
  endTime: string;
  isAvailable: boolean;
}

export interface DailySlots {
  _id: string;
  date: string;
  slots: Slot[];
}

export interface CreateBookingRequest {
  customerName: string;
  customerMobile: string;
  date: string;
  dateId: string;
  slotId: string;
  captchaToken: string;
}

export interface CreateBookingResult {
  bookingId: string;
}

export interface AdminLoginResult {
  token: string;
  expiresIn: number;
  expiresAt: number;
  admin: { id: string; name: string; email: string };
}
