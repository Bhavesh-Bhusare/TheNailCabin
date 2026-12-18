import { describe, expect, it } from "vitest";
import {
  ERROR_CODES,
  errorCodeForStatus,
  fail,
  getErrorCode,
  getErrorMessage,
  ok,
} from "./api.js";

describe("response helpers", () => {
  it("wraps data in the success shape", () => {
    expect(ok({ a: 1 })).toEqual({ success: true, data: { a: 1 } });
  });
  it("builds the failure shape with a code derived from the status", () => {
    expect(fail(429, "Slow down")).toEqual({
      success: false,
      error: { code: "RATE_LIMITED", message: "Slow down", status: 429 },
    });
    expect(fail(409, "Taken", ERROR_CODES.SLOT_TAKEN).error.code).toBe(
      "SLOT_TAKEN",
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
  it("reads the error code", () => {
    expect(getErrorCode(fail(409, "x", "SLOT_TAKEN"))).toBe("SLOT_TAKEN");
    expect(getErrorCode({})).toBeUndefined();
  });
});
