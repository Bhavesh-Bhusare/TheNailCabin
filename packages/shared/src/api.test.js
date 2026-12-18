import { describe, expect, it } from "vitest";
import * as shared from "./index.js";

const { ok, fail, getErrorMessage, errorCodeForStatus, ERROR_CODES } = shared;

describe("response helpers", () => {
  it("wraps data in the success shape", () => {
    expect(ok({ a: 1 })).toEqual({ success: true, data: { a: 1 } });
  });

  it("builds the failure shape with a code derived from the status", () => {
    expect(fail(429, "Slow down")).toEqual({
      success: false,
      error: { code: "RATE_LIMITED", message: "Slow down", status: 429 },
    });
    expect(fail(403, "Bot", ERROR_CODES.CAPTCHA_FAILED).error.code).toBe(
      "CAPTCHA_FAILED",
    );
  });

  it("maps unknown statuses to a generic code", () => {
    expect(errorCodeForStatus(418)).toBe("BAD_REQUEST");
    expect(errorCodeForStatus(504)).toBe("INTERNAL_ERROR");
  });
});

describe("getErrorMessage reads every shape the API has sent", () => {
  it.each([
    [{ success: false, error: { code: "X", message: "new" } }, "new"],
    [{ error: { status: 429, message: "phase0" } }, "phase0"],
    [{ success: false, message: "legacy" }, "legacy"],
    [{ success: true, message: "not an error" }, "fallback"],
    ["<html>", "fallback"],
    [null, "fallback"],
  ])("%j -> %s", (body, expected) => {
    expect(getErrorMessage(body, "fallback")).toBe(expected);
  });
});

describe("validation rules", () => {
  it.each(["9876543210", "6000000000"])("accepts %s", (m) => {
    expect(shared.INDIAN_MOBILE_REGEX.test(m)).toBe(true);
  });
  it.each(["5876543210", "987654321", "98765432100", "+919876543210"])(
    "rejects %s",
    (m) => {
      expect(shared.INDIAN_MOBILE_REGEX.test(m)).toBe(false);
    },
  );
});

describe("exports match index.d.ts", () => {
  it("exposes exactly the declared runtime values", () => {
    expect(Object.keys(shared).sort()).toEqual(
      [
        "BOOKING_STATUSES",
        "CUSTOMER_NAME",
        "DATE_KEY_REGEX",
        "ERROR_CODES",
        "INDIAN_MOBILE_REGEX",
        "MESSAGES",
        "OBJECT_ID_REGEX",
        "PAYMENT_MODES",
        "PAYMENT_STATUSES",
        "TIMEZONE",
        "errorCodeForStatus",
        "fail",
        "getErrorMessage",
        "ok",
      ].sort(),
    );
  });
});
