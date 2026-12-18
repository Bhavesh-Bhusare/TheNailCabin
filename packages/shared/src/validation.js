// Validation rules shared by the server (authoritative) and the forms (fast
// feedback). Plain values, so they work with Joi, Zod or react-hook-form.

/** 10-digit Indian mobile number starting with 6, 7, 8 or 9. */
export const INDIAN_MOBILE_REGEX = /^[6-9]\d{9}$/;

/** Calendar date as sent over the API: YYYY-MM-DD. */
export const DATE_KEY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

/** 24-character hex MongoDB ObjectId. */
export const OBJECT_ID_REGEX = /^[a-f\d]{24}$/i;

export const CUSTOMER_NAME = Object.freeze({ min: 2, max: 50 });

export const MESSAGES = Object.freeze({
  mobileInvalid: "Enter a valid 10-digit Indian mobile number",
  nameLength: `Name must be ${CUSTOMER_NAME.min}-${CUSTOMER_NAME.max} characters`,
  dateInvalid: "Date must be in YYYY-MM-DD format",
});
