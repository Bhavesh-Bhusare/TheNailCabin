import { describe, expect, it } from "vitest";
import {
  addPaymentSchema,
  createBookingSchema,
  INDIAN_MOBILE_REGEX,
  loginSchema,
} from "./validation.js";

const booking = {
  date: "2027-01-10",
  startTime: "10:00",
  name: "  Asha Rao ",
  mobile: "9876543210",
  captchaToken: "t",
};

describe("createBookingSchema", () => {
  it("accepts a valid booking and trims the name", () => {
    const parsed = createBookingSchema.parse(booking);
    expect(parsed.name).toBe("Asha Rao");
    expect(parsed.email).toBeUndefined();
  });
  it("treats an empty email as not given, lowercases a real one", () => {
    expect(
      createBookingSchema.parse({ ...booking, email: "" }).email,
    ).toBeUndefined();
    expect(
      createBookingSchema.parse({ ...booking, email: "A@B.Co" }).email,
    ).toBe("a@b.co");
  });
  it.each([
    [{ mobile: "5876543210" }],
    [{ mobile: "98765" }],
    [{ date: "2027-02-30" }],
    [{ startTime: "25:00" }],
    [{ name: "A" }],
    [{ email: "not-an-email" }],
    [{ captchaToken: "" }],
  ])("rejects %j", (change) => {
    expect(
      createBookingSchema.safeParse({ ...booking, ...change }).success,
    ).toBe(false);
  });
});

describe("other schemas", () => {
  it("rejects operator objects in login", () => {
    expect(
      loginSchema.safeParse({ email: { $ne: null }, password: "x" }).success,
    ).toBe(false);
  });
  it("payments must be whole, positive rupees", () => {
    const base = { bookingId: "a".repeat(24), paymentMode: "upi" };
    expect(addPaymentSchema.safeParse({ ...base, amount: 500 }).success).toBe(
      true,
    );
    expect(addPaymentSchema.safeParse({ ...base, amount: "500" }).success).toBe(
      true,
    );
    expect(addPaymentSchema.safeParse({ ...base, amount: 0 }).success).toBe(
      false,
    );
    expect(addPaymentSchema.safeParse({ ...base, amount: 99.5 }).success).toBe(
      false,
    );
  });
  it.each(["9876543210", "6000000000"])("mobile %s is valid", (m) => {
    expect(INDIAN_MOBILE_REGEX.test(m)).toBe(true);
  });
});
