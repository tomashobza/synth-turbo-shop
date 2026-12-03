import { type Currency, type Money, multiply, sum, zero } from "./money.js";

export type TaxCategory = "standard" | "reduced" | "exempt";

export interface CartLine {
  readonly productId: string;
  readonly sku: string;
  readonly name: string;
  readonly categoryIds: readonly string[];
  readonly unitPrice: Money;
  readonly quantity: number;
  readonly taxCategory?: TaxCategory;
}

export const MAX_LINE_QUANTITY = 99;

export class InvalidCartError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidCartError";
  }
}

export function lineSubtotal(line: CartLine): Money {
  return multiply(line.unitPrice, line.quantity);
}

export function cartSubtotal(lines: readonly CartLine[], currency: Currency = "USD"): Money {
  return lines.length === 0 ? zero(currency) : sum(lines.map(lineSubtotal));
}

export function cartItemCount(lines: readonly { quantity: number }[]): number {
  return lines.reduce((n, l) => n + l.quantity, 0);
}

/** Validates invariants the pricing engine relies on; throws on the first violation. */
export function assertValidCart(lines: readonly CartLine[]): Currency | undefined {
  const currency = lines[0]?.unitPrice.currency;
  const seen = new Set<string>();
  for (const line of lines) {
    if (!Number.isInteger(line.quantity) || line.quantity < 1) {
      throw new InvalidCartError(`Line ${line.sku} has invalid quantity ${line.quantity}`);
    }
    if (line.quantity > MAX_LINE_QUANTITY) {
      throw new InvalidCartError(`Line ${line.sku} exceeds max quantity ${MAX_LINE_QUANTITY}`);
    }
    if (line.unitPrice.amount < 0) {
      throw new InvalidCartError(`Line ${line.sku} has a negative price`);
    }
    if (line.unitPrice.currency !== currency) {
      throw new InvalidCartError("All cart lines must share one currency");
    }
    if (seen.has(line.productId)) {
      throw new InvalidCartError(`Duplicate line for product ${line.productId}`);
    }
    seen.add(line.productId);
  }
  return currency;
}

/** Returns the new quantity for a line after adding `delta`, clamped to the allowed range. */
export function clampQuantity(current: number, delta: number): number {
  return Math.max(0, Math.min(MAX_LINE_QUANTITY, current + delta));
}
