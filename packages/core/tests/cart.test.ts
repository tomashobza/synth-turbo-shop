import { describe, expect, it } from "vitest";
import {
  InvalidCartError,
  MAX_LINE_QUANTITY,
  assertValidCart,
  cartItemCount,
  cartSubtotal,
  clampQuantity,
  lineSubtotal,
} from "../src/cart.js";
import { money } from "../src/money.js";
import { line } from "./fixtures.js";

describe("cart", () => {
  it("computes line and cart subtotals", () => {
    const lines = [
      line({ productId: "a", unitPrice: money(1250), quantity: 2 }),
      line({ productId: "b", unitPrice: money(399), quantity: 3 }),
    ];
    expect(lineSubtotal(lines[0]!)).toEqual(money(2500));
    expect(cartSubtotal(lines)).toEqual(money(3697));
    expect(cartItemCount(lines)).toBe(5);
  });

  it("has a zero subtotal when empty", () => {
    expect(cartSubtotal([], "GBP")).toEqual(money(0, "GBP"));
  });

  it("validates quantities, prices, currencies and duplicates", () => {
    expect(() => assertValidCart([line({ productId: "a", quantity: 0 })])).toThrow(
      InvalidCartError,
    );
    expect(() => assertValidCart([line({ productId: "a", quantity: 1.5 })])).toThrow(
      InvalidCartError,
    );
    expect(() =>
      assertValidCart([line({ productId: "a", quantity: MAX_LINE_QUANTITY + 1 })]),
    ).toThrow(/max quantity/);
    expect(() => assertValidCart([line({ productId: "a", unitPrice: money(-1) })])).toThrow(
      /negative/,
    );
    expect(() =>
      assertValidCart([
        line({ productId: "a" }),
        line({ productId: "b", unitPrice: money(100, "EUR") }),
      ]),
    ).toThrow(/currency/);
    expect(() => assertValidCart([line({ productId: "a" }), line({ productId: "a" })])).toThrow(
      /Duplicate/,
    );
  });

  it("returns the cart currency for valid carts", () => {
    expect(assertValidCart([line({ productId: "a", unitPrice: money(5, "EUR") })])).toBe("EUR");
    expect(assertValidCart([])).toBeUndefined();
  });

  it("clamps quantity changes", () => {
    expect(clampQuantity(2, 3)).toBe(5);
    expect(clampQuantity(2, -5)).toBe(0);
    expect(clampQuantity(98, 10)).toBe(MAX_LINE_QUANTITY);
  });
});
