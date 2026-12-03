import { describe, expect, it } from "vitest";
import {
  CurrencyMismatchError,
  add,
  allocate,
  equals,
  formatMoney,
  isCurrency,
  max,
  min,
  money,
  multiply,
  parseMoney,
  percentage,
  roundHalfUp,
  subtract,
  sum,
  toMajorUnits,
  zero,
} from "../src/money.js";

describe("money", () => {
  it("rejects fractional minor units", () => {
    expect(() => money(10.5)).toThrow(RangeError);
    expect(() => money(Number.MAX_SAFE_INTEGER + 1)).toThrow(RangeError);
  });

  it("adds and subtracts in the same currency", () => {
    expect(add(money(150), money(275))).toEqual(money(425));
    expect(subtract(money(150), money(275))).toEqual(money(-125));
  });

  it("refuses to mix currencies", () => {
    expect(() => add(money(1, "USD"), money(1, "EUR"))).toThrow(CurrencyMismatchError);
    expect(() => min(money(1, "USD"), money(1, "GBP"))).toThrow(CurrencyMismatchError);
  });

  it("sums an empty list to zero in the requested currency", () => {
    expect(sum([], "EUR")).toEqual(zero("EUR"));
    expect(sum([money(1), money(2), money(3)])).toEqual(money(6));
  });

  it("multiplies by integer quantities only", () => {
    expect(multiply(money(333), 3)).toEqual(money(999));
    expect(() => multiply(money(333), 1.5)).toThrow(RangeError);
  });

  it("compares", () => {
    expect(min(money(5), money(3))).toEqual(money(3));
    expect(max(money(5), money(3))).toEqual(money(5));
    expect(equals(money(5), money(5))).toBe(true);
    expect(equals(money(5, "USD"), money(5, "EUR"))).toBe(false);
  });

  it("recognises supported currencies", () => {
    expect(isCurrency("USD")).toBe(true);
    expect(isCurrency("JPY")).toBe(false);
  });
});

describe("rounding and percentages", () => {
  it("rounds half away from zero", () => {
    expect(roundHalfUp(2.5)).toBe(3);
    expect(roundHalfUp(-2.5)).toBe(-3);
    expect(roundHalfUp(2.4999)).toBe(2);
  });

  it("computes percentages in basis points", () => {
    expect(percentage(money(1999), 1000)).toEqual(money(200));
    expect(percentage(money(1), 5000)).toEqual(money(1));
    expect(percentage(money(999), 3333)).toEqual(money(333));
    expect(() => percentage(money(100), 12.5)).toThrow(RangeError);
  });
});

describe("allocate", () => {
  it("always distributes the exact total", () => {
    const parts = allocate(money(100), [1, 1, 1]);
    expect(parts.map((p) => p.amount)).toEqual([34, 33, 33]);
    expect(sum(parts).amount).toBe(100);
  });

  it("allocates proportionally to weights", () => {
    expect(allocate(money(1000), [3000, 1000]).map((p) => p.amount)).toEqual([750, 250]);
  });

  it("gives leftover cents to the largest remainders first", () => {
    expect(allocate(money(10), [1, 2, 4]).map((p) => p.amount)).toEqual([1, 3, 6]);
  });

  it("splits evenly when all weights are zero", () => {
    expect(allocate(money(5), [0, 0]).map((p) => p.amount)).toEqual([3, 2]);
  });

  it("handles negative totals", () => {
    expect(allocate(money(-7), [1, 1]).map((p) => p.amount)).toEqual([-4, -3]);
  });

  it("rejects negative weights and returns nothing for no weights", () => {
    expect(() => allocate(money(5), [1, -1])).toThrow(RangeError);
    expect(allocate(money(5), [])).toEqual([]);
  });

  it("never loses a cent across many random splits", () => {
    for (let seed = 1; seed < 200; seed++) {
      const weights = Array.from({ length: (seed % 7) + 1 }, (_, i) => ((seed * (i + 3)) % 97) + 1);
      const total = money((seed * 7919) % 100_000);
      expect(sum(allocate(total, weights)).amount).toBe(total.amount);
    }
  });
});

describe("parse and format", () => {
  it("parses decimal strings into minor units", () => {
    expect(parseMoney("12.5")).toEqual(money(1250));
    expect(parseMoney(" 0.07 ")).toEqual(money(7));
    expect(parseMoney("19")).toEqual(money(1900));
    expect(parseMoney("-3.10")).toEqual(money(-310));
  });

  it("rejects malformed input", () => {
    expect(() => parseMoney("12.345")).toThrow(RangeError);
    expect(() => parseMoney("abc")).toThrow(RangeError);
    expect(() => parseMoney("1,000")).toThrow(RangeError);
    expect(() => parseMoney("")).toThrow(RangeError);
  });

  it("formats for display", () => {
    expect(formatMoney(money(123456))).toBe("$1,234.56");
    expect(formatMoney(money(500, "EUR"), "de-DE")).toBe("5,00\u00a0€");
    expect(toMajorUnits(money(1999))).toBe(19.99);
  });
});
