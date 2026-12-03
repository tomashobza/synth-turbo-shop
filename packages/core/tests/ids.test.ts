import { describe, expect, it } from "vitest";
import { isValidSku, isValidSlug, orderNumber, slugify } from "../src/ids.js";

describe("ids", () => {
  it("builds order numbers from the date and an rng", () => {
    let i = 0;
    const seq = [0, 0.99, 0.5, 0.25, 0.1, 0.75];
    expect(orderNumber(new Date("2026-07-04T23:59:00Z"), () => seq[i++]!)).toBe(
      "TS-20260704-A9SJD2",
    );
    expect(orderNumber(new Date())).toMatch(/^TS-\d{8}-[A-Z2-9]{6}$/);
  });

  it("slugifies product names", () => {
    expect(slugify("  Crème Brûlée Torch & Stand!  ")).toBe("creme-brulee-torch-and-stand");
    expect(slugify("---")).toBe("");
    expect(slugify("a".repeat(100))).toHaveLength(80);
  });

  it("validates slugs and skus", () => {
    expect(isValidSlug("linen-shirt")).toBe(true);
    expect(isValidSlug("Linen shirt")).toBe(false);
    expect(isValidSlug("-x")).toBe(false);
    expect(isValidSku("TS-001")).toBe(true);
    expect(isValidSku("ts-001")).toBe(false);
    expect(isValidSku("X")).toBe(false);
  });
});
