import type { RequestHandler } from "express";
import type { ZodType } from "zod";
import { ERROR_CODES, formatIssues } from "@nail-cabin/shared";
import { AppError } from "../lib/errors.js";

/**
 * Validates and replaces req.body (or req.query as `req.validatedQuery`).
 * Unknown fields are dropped; failures are 422 VALIDATION_ERROR.
 */
export function validateBody(schema: ZodType): RequestHandler {
  return (req, _res, next) => {
    const result = schema.safeParse(req.body ?? {});
    if (!result.success)
      return next(
        new AppError(
          422,
          formatIssues(result.error),
          ERROR_CODES.VALIDATION_ERROR,
        ),
      );
    req.body = result.data;
    next();
  };
}

export function validateQuery(schema: ZodType): RequestHandler {
  return (req, res, next) => {
    const result = schema.safeParse(req.query);
    if (!result.success)
      return next(
        new AppError(
          422,
          formatIssues(result.error),
          ERROR_CODES.VALIDATION_ERROR,
        ),
      );
    res.locals.query = result.data;
    next();
  };
}
