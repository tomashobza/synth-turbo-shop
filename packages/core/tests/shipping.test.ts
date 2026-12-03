import { describe, expect, it } from "vitest";
import { money } from "../src/money.js";
import {
  DEFAULT_SHIPPING_RATES,
  findShippingRate,
  isShippingMethod,
  shippingCost,
} from "../src/shipping.js";

describe("shipping", () => {
  const standard = findShippingRate("standard");
  const express = findShippingRate("express");

  it("finds rates by method", () => {
    expect(standard.price).toEqual(money(599));
    expect(() => findShippingRate("standard", [])).toThrow(RangeError);
    expect(isShippingMethod("express")).toBe(true);
    expect(isShippingMethod("drone")).toBe(false);
    expect(DEFAULT_SHIPPING_RATES).toHaveLength(2);
  });

  it("charges standard shipping below the free threshold", () => {
    expect(shippingCost(standard, money(7499), false)).toEqual({
      cost: money(599),
      discount: money(0),
    });
  });

  it("ships standard free at or above the threshold", () => {
    expect(shippingCost(standard, money(7500), false).discount).toEqual(money(599));
  });

  it("applies free-shipping promotions to standard only", () => {
    expect(shippingCost(standard, money(100), true).discount).toEqual(money(599));
    expect(shippingCost(express, money(100), true).discount).toEqual(money(0));
    expect(shippingCost(express, money(1_000_000), false).discount).toEqual(money(0));
  });
});
