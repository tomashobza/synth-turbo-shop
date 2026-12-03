import { describe, expect, it } from "vitest";
import { money } from "../src/money.js";
import {
  DEFAULT_TAX_TABLE,
  UnsupportedDestinationError,
  computeTax,
  normalizeRegion,
  resolveJurisdiction,
  supportedCountries,
} from "../src/tax.js";

describe("resolveJurisdiction", () => {
  it("prefers a regional rate over the country default", () => {
    expect(resolveJurisdiction({ country: "US", region: "CA" }).name).toBe("California");
    expect(resolveJurisdiction({ country: "us", region: " ny " }).name).toBe("New York");
  });

  it("falls back to the country default for unknown regions", () => {
    expect(resolveJurisdiction({ country: "US", region: "OR" }).name).toMatch(/no sales tax/);
    expect(resolveJurisdiction({ country: "US" }).rates.standard).toBe(0);
  });

  it("throws for countries we do not ship to", () => {
    expect(() => resolveJurisdiction({ country: "FR" })).toThrow(UnsupportedDestinationError);
  });

  it("uses a custom table when given", () => {
    const table = [
      {
        country: "FR",
        name: "France",
        rates: { standard: 2000, reduced: 550, exempt: 0 },
        inclusive: true,
        taxShipping: true,
      },
    ];
    expect(resolveJurisdiction({ country: "FR" }, table).name).toBe("France");
  });

  it("lists supported countries once each", () => {
    expect(supportedCountries()).toEqual(["DE", "GB", "US"]);
    expect(supportedCountries(DEFAULT_TAX_TABLE.filter((j) => j.country !== "GB"))).toEqual([
      "DE",
      "US",
    ]);
  });

  it("normalizes regions", () => {
    expect(normalizeRegion("  ca")).toBe("CA");
    expect(normalizeRegion("")).toBeUndefined();
    expect(normalizeRegion(null)).toBeUndefined();
  });
});

describe("computeTax", () => {
  it("adds exclusive tax with half-up rounding", () => {
    expect(computeTax(money(1000), 725, false)).toEqual(money(73));
    expect(computeTax(money(200), 625, false)).toEqual(money(13));
  });

  it("extracts inclusive VAT from a gross price", () => {
    // 11.90 gross at 19% contains exactly 1.90 VAT.
    expect(computeTax(money(1190), 1900, true)).toEqual(money(190));
    expect(computeTax(money(1000), 2000, true)).toEqual(money(167));
  });

  it("is zero for zero rates or amounts", () => {
    expect(computeTax(money(1000), 0, false)).toEqual(money(0));
    expect(computeTax(money(0), 1900, true)).toEqual(money(0));
  });

  it("keeps the currency", () => {
    expect(computeTax(money(1000, "EUR"), 1900, true).currency).toBe("EUR");
  });
});
