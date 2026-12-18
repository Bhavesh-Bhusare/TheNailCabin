// Validation shared by the API (authoritative) and the forms (fast feedback).
import { z } from "zod";
import { BOOKING_STATUSES, PAYMENT_MODES } from "./constants.js";
import { isValidDateKey } from "./time.js";

/** 10-digit Indian mobile number starting with 6, 7, 8 or 9. */
export const INDIAN_MOBILE_REGEX = /^[6-9]\d{9}$/;
export const DATE_KEY_REGEX = /^\d{4}-\d{2}-\d{2}$/;
export const TIME_KEY_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;
export const OBJECT_ID_REGEX = /^[a-f\d]{24}$/i;
export const CUSTOMER_NAME = Object.freeze({ min: 2, max: 50 });

export const MESSAGES = Object.freeze({
  mobileInvalid: "Enter a valid 10-digit Indian mobile number",
  nameLength: `Name must be ${CUSTOMER_NAME.min}-${CUSTOMER_NAME.max} characters`,
  dateInvalid: "Date must be a real date in YYYY-MM-DD format",
  timeInvalid: "Time must be in HH:mm format",
  emailInvalid: "Enter a valid email address",
  idInvalid: "Invalid id",
});

export const dateKeySchema = z
  .string()
  .refine(isValidDateKey, MESSAGES.dateInvalid);
export const timeKeySchema = z
  .string()
  .regex(TIME_KEY_REGEX, MESSAGES.timeInvalid);
export const objectIdSchema = z
  .string()
  .regex(OBJECT_ID_REGEX, MESSAGES.idInvalid);
export const mobileSchema = z
  .string()
  .trim()
  .regex(INDIAN_MOBILE_REGEX, MESSAGES.mobileInvalid);
export const nameSchema = z
  .string()
  .trim()
  .min(CUSTOMER_NAME.min, MESSAGES.nameLength)
  .max(CUSTOMER_NAME.max, MESSAGES.nameLength);
/** Optional email: an empty string counts as "not given". */
export const optionalEmailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(254)
  .transform((v) => (v === "" ? undefined : v))
  .pipe(z.email(MESSAGES.emailInvalid).optional())
  .optional();
const captchaTokenSchema = z
  .string()
  .min(1, "Bot check token is missing")
  .max(4000);

export const availabilityQuerySchema = z.object({ date: dateKeySchema });

export const createBookingSchema = z.object({
  date: dateKeySchema,
  startTime: timeKeySchema,
  name: nameSchema,
  mobile: mobileSchema,
  email: optionalEmailSchema,
  serviceId: objectIdSchema.optional(),
  captchaToken: captchaTokenSchema,
});
export type CreateBookingInput = z.infer<typeof createBookingSchema>;

export const rescheduleSchema = z.object({
  date: dateKeySchema,
  startTime: timeKeySchema,
});
export type RescheduleInput = z.infer<typeof rescheduleSchema>;

export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(254)
    .pipe(z.email(MESSAGES.emailInvalid)),
  password: z.string().min(1, "Password is required").max(128),
});

export const updateStatusSchema = z.object({
  bookingId: objectIdSchema,
  status: z.enum(BOOKING_STATUSES),
});

export const addPaymentSchema = z.object({
  bookingId: objectIdSchema,
  amount: z.coerce
    .number()
    .int("Amount must be whole rupees")
    .positive("Amount must be more than 0")
    .max(10_000_000),
  paymentMode: z.enum(PAYMENT_MODES),
});

/** Turns Zod issues into one readable sentence. */
export function formatIssues(error: z.ZodError): string {
  return error.issues
    .map((issue) =>
      issue.path.length
        ? `${issue.path.join(".")}: ${issue.message}`
        : issue.message,
    )
    .join("; ");
}
