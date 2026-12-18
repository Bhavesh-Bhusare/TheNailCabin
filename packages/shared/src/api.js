// One response shape for every endpoint:
//   success: { success: true,  data }
//   failure: { success: false, error: { code, message, status } }

export const ERROR_CODES = Object.freeze({
  BAD_REQUEST: "BAD_REQUEST",
  VALIDATION_ERROR: "VALIDATION_ERROR",
  UNAUTHORIZED: "UNAUTHORIZED",
  FORBIDDEN: "FORBIDDEN",
  CAPTCHA_FAILED: "CAPTCHA_FAILED",
  NOT_FOUND: "NOT_FOUND",
  CONFLICT: "CONFLICT",
  PAYLOAD_TOO_LARGE: "PAYLOAD_TOO_LARGE",
  UNSUPPORTED_MEDIA_TYPE: "UNSUPPORTED_MEDIA_TYPE",
  RATE_LIMITED: "RATE_LIMITED",
  INTERNAL_ERROR: "INTERNAL_ERROR",
  SERVICE_UNAVAILABLE: "SERVICE_UNAVAILABLE",
});

const CODE_BY_STATUS = {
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

/** @param {number} status */
export function errorCodeForStatus(status) {
  return (
    CODE_BY_STATUS[/** @type {keyof typeof CODE_BY_STATUS} */ (status)] ??
    (status >= 500 ? ERROR_CODES.INTERNAL_ERROR : ERROR_CODES.BAD_REQUEST)
  );
}

/**
 * @template T
 * @param {T} data
 */
export function ok(data) {
  return { success: /** @type {const} */ (true), data };
}

/**
 * @param {number} status
 * @param {string} message
 * @param {string} [code]
 */
export function fail(status, message, code) {
  return {
    success: /** @type {const} */ (false),
    error: { code: code ?? errorCodeForStatus(status), message, status },
  };
}

/**
 * Error message from any response body the API has ever sent: the current
 * shape, the Phase 0 shape `{ error: { status, message } }` and the older
 * `{ success: false, message }`. Lets clients deploy before or after the API.
 * @param {unknown} body
 * @param {string} fallback
 */
export function getErrorMessage(body, fallback) {
  if (body && typeof body === "object") {
    const b = /** @type {Record<string, any>} */ (body);
    if (typeof b.error?.message === "string") return b.error.message;
    if (typeof b.message === "string" && b.success === false) return b.message;
  }
  return fallback;
}
