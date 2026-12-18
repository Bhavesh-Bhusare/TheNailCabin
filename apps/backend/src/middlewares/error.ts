import type { ErrorRequestHandler, RequestHandler } from "express";
import { fail } from "@nail-cabin/shared";
import { AppError, notFound } from "../lib/errors.js";

const GENERIC_SERVER_ERROR = "Something went wrong. Please try again later.";

export const notFoundHandler: RequestHandler = (_req, _res, next) => {
  // Do not echo the requested URL back to the client.
  next(notFound("Route not found"));
};

type HttpLikeError = {
  status?: number;
  statusCode?: number;
  expose?: boolean;
  message?: string;
  type?: string;
};

export const errorHandler: ErrorRequestHandler = (err, req, res, next) => {
  if (res.headersSent) return next(err);

  if (err instanceof AppError) {
    res.status(err.status).send(fail(err.status, err.message, err.code));
    return;
  }

  // body-parser / express errors (malformed JSON 400, payload 413, ...) carry
  // a status and `expose`; their messages are safe to show.
  const e = err as HttpLikeError;
  const status = e?.status ?? e?.statusCode ?? 500;
  if (status >= 500) {
    // Full details stay in the server logs only.
    req.log?.error({ err }, "Request failed");
    res.status(500).send(fail(500, GENERIC_SERVER_ERROR));
    return;
  }
  const message =
    e.expose === false || !e.message
      ? "The request could not be processed."
      : e.message;
  res.status(status).send(fail(status, message));
};
