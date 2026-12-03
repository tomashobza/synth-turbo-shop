import type { TaxCategory } from "./cart.js";
import { type Money, money, roundHalfUp } from "./money.js";

export interface Address {
  readonly country: string;
  readonly region?: string | null;
  readonly postalCode?: string | null;
}

export interface TaxJurisdiction {
  readonly country: string;
  /** Omit for a country-wide default. */
  readonly region?: string;
  readonly name: string;
  /** Rates in basis points per tax category. */
  readonly rates: Readonly<Record<TaxCategory, number>>;
  /** VAT-style jurisdictions quote prices with tax already included. */
  readonly inclusive: boolean;
  readonly taxShipping: boolean;
}

export class UnsupportedDestinationError extends Error {
  constructor(address: Address) {
    super(`We do not ship to ${address.country}${address.region ? `/${address.region}` : ""}`);
    this.name = "UnsupportedDestinationError";
  }
}

export const DEFAULT_TAX_TABLE: readonly TaxJurisdiction[] = [
  {
    country: "US",
    name: "US (no sales tax nexus)",
    rates: { standard: 0, reduced: 0, exempt: 0 },
    inclusive: false,
    taxShipping: false,
  },
  {
    country: "US",
    region: "CA",
    name: "California",
    rates: { standard: 725, reduced: 0, exempt: 0 },
    inclusive: false,
    taxShipping: false,
  },
  {
    country: "US",
    region: "NY",
    name: "New York",
    rates: { standard: 400, reduced: 0, exempt: 0 },
    inclusive: false,
    taxShipping: true,
  },
  {
    country: "US",
    region: "TX",
    name: "Texas",
    rates: { standard: 625, reduced: 0, exempt: 0 },
    inclusive: false,
    taxShipping: true,
  },
  {
    country: "DE",
    name: "Germany VAT",
    rates: { standard: 1900, reduced: 700, exempt: 0 },
    inclusive: true,
    taxShipping: true,
  },
  {
    country: "GB",
    name: "UK VAT",
    rates: { standard: 2000, reduced: 500, exempt: 0 },
    inclusive: true,
    taxShipping: true,
  },
];

export function normalizeRegion(value: string | null | undefined): string | undefined {
  const trimmed = value?.trim().toUpperCase();
  return trimmed ? trimmed : undefined;
}

/** Picks the most specific jurisdiction: country+region beats a country-wide default. */
export function resolveJurisdiction(
  address: Address,
  table: readonly TaxJurisdiction[] = DEFAULT_TAX_TABLE,
): TaxJurisdiction {
  const country = address.country.trim().toUpperCase();
  const region = normalizeRegion(address.region);
  const regional = region
    ? table.find((j) => j.country === country && j.region === region)
    : undefined;
  const found = regional ?? table.find((j) => j.country === country && j.region === undefined);
  if (!found) throw new UnsupportedDestinationError(address);
  return found;
}

export function supportedCountries(
  table: readonly TaxJurisdiction[] = DEFAULT_TAX_TABLE,
): string[] {
  return [...new Set(table.map((j) => j.country))].sort();
}

/**
 * Tax contained in or added to `taxable`. For inclusive jurisdictions the
 * amount is already part of the price, so callers must not add it to the total.
 */
export function computeTax(taxable: Money, rateBps: number, inclusive: boolean): Money {
  if (rateBps === 0 || taxable.amount === 0) return money(0, taxable.currency);
  if (inclusive) {
    const net = roundHalfUp((taxable.amount * 10_000) / (10_000 + rateBps));
    return money(taxable.amount - net, taxable.currency);
  }
  return money(roundHalfUp((taxable.amount * rateBps) / 10_000), taxable.currency);
}
