import type { CartLine } from "../src/cart.js";
import { money } from "../src/money.js";
import type { Promotion } from "../src/promotions.js";

export function line(overrides: Partial<CartLine> & { productId: string }): CartLine {
  return {
    sku: overrides.productId.toUpperCase(),
    name: `Product ${overrides.productId}`,
    categoryIds: [],
    unitPrice: money(1000),
    quantity: 1,
    ...overrides,
  };
}

export function promo(overrides: Partial<Promotion> & Pick<Promotion, "id" | "rule">): Promotion {
  return {
    name: `Promo ${overrides.id}`,
    stacking: "stackable",
    priority: 100,
    active: true,
    ...overrides,
  };
}

export const NOW = new Date("2026-03-15T12:00:00Z");
