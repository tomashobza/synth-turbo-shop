import { describe, expect, it } from "vitest";
import {
  cartItemSchema,
  checkoutSchema,
  fieldErrors,
  formValues,
  isUuid,
  loginSchema,
  parseExpiry,
  promoCodeSchema,
  registerSchema,
  safeNextPath,
} from "@/lib/validation";

const validCheckout = {
  email: " Buyer@Example.com ",
  name: "Ada Lovelace",
  line1: "1 Market St",
  city: "San Francisco",
  region: "ca",
  postalCode: "94105",
  country: "US",
  shippingMethod: "standard",
  cardName: "Ada Lovelace",
  cardNumber: "4242 4242 4242 4242",
  cardExpiry: "12/30",
  cardCvc: "123",
};

describe("checkoutSchema", () => {
  it("normalizes a valid submission", () => {
    const parsed = checkoutSchema.parse(validCheckout);
    expect(parsed).toMatchObject({
      email: "buyer@example.com",
      region: "CA",
      cardNumber: "4242424242424242",
      line2: "",
    });
  });

  it("requires a two-letter state for US addresses only", () => {
    const us = checkoutSchema.safeParse({ ...validCheckout, region: "California" });
    expect(us.success).toBe(false);
    if (!us.success) expect(fieldErrors(us.error).region).toMatch(/two-letter/);
    expect(checkoutSchema.safeParse({ ...validCheckout, country: "DE", region: "" }).success).toBe(
      true,
    );
  });

  it("reports one message per invalid field", () => {
    const result = checkoutSchema.safeParse({
      ...validCheckout,
      email: "nope",
      country: "FR",
      cardExpiry: "13/30",
      cardNumber: "12",
      cardCvc: "1",
      shippingMethod: "drone",
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(Object.keys(fieldErrors(result.error)).sort()).toEqual(
        ["cardCvc", "cardExpiry", "cardNumber", "country", "email", "shippingMethod"].sort(),
      );
      expect(fieldErrors(result.error).country).toBe("We do not ship there yet");
    }
  });
});

describe("auth schemas", () => {
  it("requires matching passwords of at least 8 characters", () => {
    const base = {
      name: "Ada",
      email: "a@b.co",
      password: "longenough",
      confirmPassword: "longenough",
    };
    expect(registerSchema.safeParse(base).success).toBe(true);
    const mismatch = registerSchema.safeParse({ ...base, confirmPassword: "different" });
    expect(!mismatch.success && fieldErrors(mismatch.error)).toEqual({
      confirmPassword: "Passwords do not match",
    });
    const short = registerSchema.safeParse({
      ...base,
      password: "short",
      confirmPassword: "short",
    });
    expect(!short.success && fieldErrors(short.error).password).toMatch(/at least 8/);
  });

  it("validates login input", () => {
    expect(loginSchema.safeParse({ email: "a@b.co", password: "" }).success).toBe(false);
    expect(loginSchema.parse({ email: "A@B.CO", password: "x" }).email).toBe("a@b.co");
  });
});

describe("cart and promo input", () => {
  it("coerces quantities and validates product ids", () => {
    const id = "2b1f4c1e-8f3a-4c55-9d7e-1a2b3c4d5e6f";
    expect(cartItemSchema.parse({ productId: id, quantity: "3" })).toEqual({
      productId: id,
      quantity: 3,
    });
    expect(cartItemSchema.safeParse({ productId: "x", quantity: "1" }).success).toBe(false);
    expect(cartItemSchema.safeParse({ productId: id, quantity: "1.5" }).success).toBe(false);
    expect(cartItemSchema.safeParse({ productId: id, quantity: "100" }).success).toBe(false);
  });

  it("accepts simple promo codes only", () => {
    expect(promoCodeSchema.parse(" welcome10 ")).toBe("welcome10");
    expect(promoCodeSchema.safeParse("").success).toBe(false);
    expect(promoCodeSchema.safeParse("DROP TABLE;").success).toBe(false);
  });

  it("recognises uuids", () => {
    expect(isUuid("2B1F4C1E-8F3A-4C55-9D7E-1A2B3C4D5E6F")).toBe(true);
    expect(isUuid("not-a-uuid")).toBe(false);
  });
});

describe("helpers", () => {
  it("parses card expiry", () => {
    expect(parseExpiry("07/29")).toEqual({ month: 7, year: 2029 });
    expect(parseExpiry("07 / 29")).toEqual({ month: 7, year: 2029 });
  });

  it("only allows local redirect targets", () => {
    expect(safeNextPath("/checkout")).toBe("/checkout");
    expect(safeNextPath("//evil.example")).toBe("/account");
    expect(safeNextPath("https://evil.example")).toBe("/account");
    expect(safeNextPath("/\\evil.example")).toBe("/account");
    expect(safeNextPath(null, "/")).toBe("/");
  });

  it("echoes form values without secrets or framework fields", () => {
    const form = new FormData();
    form.set("email", "a@b.co");
    form.set("password", "secret");
    form.set("$ACTION_ID_abc", "");
    expect(formValues(form, ["password"])).toEqual({ email: "a@b.co" });
  });
});
