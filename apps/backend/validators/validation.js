import Joi from "joi";
import {
  CUSTOMER_NAME,
  DATE_KEY_REGEX,
  INDIAN_MOBILE_REGEX,
  MESSAGES,
} from "@nail-cabin/shared";

// Validate Admin Login API: both fields must be plain strings, so query
// operator objects such as {"$ne": null} are rejected before reaching Mongo.
export const loginSchema = Joi.object({
  email: Joi.string().trim().lowercase().email().max(254).required(),
  password: Joi.string().min(1).max(128).required(),
});

// Validate Get Available Slots API
export const getAvailableSlotsSchema = Joi.object({
  date: Joi.string()
    .pattern(DATE_KEY_REGEX)
    .required()
    .messages({
      "string.pattern.base": MESSAGES.dateInvalid,
      "string.empty": "Date is required",
      "any.required": "Date is required",
    }),
}).unknown();

// Validate Create Booking API
export const createBookingSchema = Joi.object({
  customerName: Joi.string().trim().min(CUSTOMER_NAME.min).max(CUSTOMER_NAME.max).required().messages({
    "string.empty": "Customer name is required",
    "string.min": MESSAGES.nameLength,
    "string.max": MESSAGES.nameLength,
  }),

  customerMobile: Joi.string()
    .pattern(INDIAN_MOBILE_REGEX)
    .required()
    .messages({
      "string.pattern.base": MESSAGES.mobileInvalid,
      "string.empty": "Customer mobile is required",
    }),

  date: Joi.string()
    .pattern(DATE_KEY_REGEX)
    .required()
    .messages({
      "string.pattern.base": MESSAGES.dateInvalid,
      "string.empty": "Date is required",
    }),

  dateId: Joi.string().hex().length(24).required().messages({
    "string.length": "Invalid dateId",
    "string.hex": "Invalid dateId",
  }),

  slotId: Joi.string().hex().length(24).required().messages({
    "string.length": "Invalid slotId",
    "string.hex": "Invalid slotId",
  }),
}).unknown();
