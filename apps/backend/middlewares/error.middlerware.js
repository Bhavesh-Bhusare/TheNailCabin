import httpErrors from "http-errors";
import { HttpStatusCode } from "axios";
import { fail } from "@nail-cabin/shared";

const GENERIC_SERVER_ERROR = "Something went wrong. Please try again later.";

export function notFoundHandler(req, res, next) {
  // Do not echo the requested URL back to the client.
  next(httpErrors.NotFound("Route not found"));
}

export function commonErrorHandler(err, req, res, next) {
  if (err?.isJoi === true) err.status = HttpStatusCode.UnprocessableEntity;

  const status =
    err?.status || err?.statusCode || HttpStatusCode.InternalServerError;
  const isServerError = status >= 500;

  if (isServerError) {
    // Full details stay in the server logs only.
    (req.log ?? console).error({ err }, "Request failed");
  }

  // 4xx messages are written by us (or by body-parser) and safe to show.
  // 5xx messages may contain internals (driver errors, stack info): hide them.
  let message = err?.message;
  if (isServerError) message = GENERIC_SERVER_ERROR;
  else if (err?.expose === false)
    message = "The request could not be processed.";

  if (res.headersSent) return next(err);

  res.status(status).send(fail(status, message, err?.errorCode));
}
