export const CURRENCIES = ["USD", "EUR", "GBP"] as const;
export type Currency = (typeof CURRENCIES)[number];

/** An amount of money in integer minor units (e.g. cents). */
export interface Money {
  readonly amount: number;
  readonly currency: Currency;
}

export class CurrencyMismatchError extends Error {
  constructor(a: Currency, b: Currency) {
    super(`Currency mismatch: ${a} vs ${b}`);
    this.name = "CurrencyMismatchError";
  }
}

export function isCurrency(value: string): value is Currency {
  return (CURRENCIES as readonly string[]).includes(value);
}

export function money(amount: number, currency: Currency = "USD"): Money {
  if (!Number.isSafeInteger(amount)) {
    throw new RangeError(`Money amount must be a safe integer of minor units, got ${amount}`);
  }
  return { amount, currency };
}

export function zero(currency: Currency = "USD"): Money {
  return money(0, currency);
}

function assertSameCurrency(a: Money, b: Money): void {
  if (a.currency !== b.currency) throw new CurrencyMismatchError(a.currency, b.currency);
}

export function add(a: Money, b: Money): Money {
  assertSameCurrency(a, b);
  return money(a.amount + b.amount, a.currency);
}

export function subtract(a: Money, b: Money): Money {
  assertSameCurrency(a, b);
  return money(a.amount - b.amount, a.currency);
}

export function sum(values: readonly Money[], currency: Currency = "USD"): Money {
  return values.reduce((acc, v) => add(acc, v), zero(values[0]?.currency ?? currency));
}

export function multiply(a: Money, quantity: number): Money {
  if (!Number.isInteger(quantity)) throw new RangeError("Quantity must be an integer");
  return money(a.amount * quantity, a.currency);
}

export function min(a: Money, b: Money): Money {
  assertSameCurrency(a, b);
  return a.amount <= b.amount ? a : b;
}

export function max(a: Money, b: Money): Money {
  assertSameCurrency(a, b);
  return a.amount >= b.amount ? a : b;
}

export function isZero(a: Money): boolean {
  return a.amount === 0;
}

export function isNegative(a: Money): boolean {
  return a.amount < 0;
}

export function equals(a: Money, b: Money): boolean {
  return a.currency === b.currency && a.amount === b.amount;
}

/** Rounds half away from zero, which is what customers expect on receipts. */
export function roundHalfUp(value: number): number {
  const rounded = Math.round(Math.abs(value));
  return value < 0 ? -rounded : rounded;
}

/** Percentage expressed in basis points (1% = 100 bps) to keep rates integral. */
export function percentage(a: Money, basisPoints: number): Money {
  if (!Number.isInteger(basisPoints)) throw new RangeError("Basis points must be an integer");
  return money(roundHalfUp((a.amount * basisPoints) / 10_000), a.currency);
}

/**
 * Splits `total` across `weights` proportionally using the largest-remainder
 * method so the parts always add back up to exactly `total`.
 */
export function allocate(total: Money, weights: readonly number[]): Money[] {
  if (weights.length === 0) return [];
  if (weights.some((w) => w < 0)) throw new RangeError("Weights must be non-negative");
  const weightSum = weights.reduce((a, b) => a + b, 0);
  if (weightSum === 0) {
    return allocate(
      total,
      weights.map(() => 1),
    );
  }
  const sign = total.amount < 0 ? -1 : 1;
  const abs = Math.abs(total.amount);
  const raw = weights.map((w) => (abs * w) / weightSum);
  const floors = raw.map(Math.floor);
  let remainder = abs - floors.reduce((a, b) => a + b, 0);
  const order = raw
    .map((r, i) => ({ i, frac: r - Math.floor(r) }))
    .sort((a, b) => b.frac - a.frac || a.i - b.i);
  for (const { i } of order) {
    if (remainder === 0) break;
    floors[i] = (floors[i] ?? 0) + 1;
    remainder--;
  }
  return floors.map((f) => money(sign * f, total.currency));
}

const FRACTION_DIGITS: Record<Currency, number> = { USD: 2, EUR: 2, GBP: 2 };

export function toMajorUnits(a: Money): number {
  return a.amount / 10 ** FRACTION_DIGITS[a.currency];
}

/** Parses a user-entered decimal string like "12.5" into minor units. */
export function parseMoney(input: string, currency: Currency = "USD"): Money {
  const trimmed = input.trim();
  const digits = FRACTION_DIGITS[currency];
  const match = /^(-)?(\d+)(?:\.(\d+))?$/.exec(trimmed);
  if (!match) throw new RangeError(`Invalid money amount: "${input}"`);
  const [, neg, whole = "0", frac = ""] = match;
  if (frac.length > digits) {
    throw new RangeError(`Too many decimal places for ${currency}: "${input}"`);
  }
  const minor = Number(whole) * 10 ** digits + Number(frac.padEnd(digits, "0") || "0");
  return money(neg ? -minor : minor, currency);
}

export function formatMoney(a: Money, locale = "en-US"): string {
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency: a.currency,
    minimumFractionDigits: FRACTION_DIGITS[a.currency],
  }).format(toMajorUnits(a));
}
