import { describe, expect, it } from "vitest";
import { money } from "../src/money.js";
import {
  InvalidPromotionError,
  applyPromotions,
  computeRuleDiscounts,
  lineMatchesTarget,
  normalizeCode,
  validatePromotionRule,
} from "../src/promotions.js";
import { NOW, line, promo } from "./fixtures.js";

const shirt = line({
  productId: "shirt",
  categoryIds: ["apparel"],
  unitPrice: money(2000),
  quantity: 2,
});
const mug = line({
  productId: "mug",
  categoryIds: ["kitchen"],
  unitPrice: money(1000),
  quantity: 1,
});

const amounts = (xs: readonly { amount: number }[]) => xs.map((x) => x.amount);

describe("targets", () => {
  it("matches all, products and categories", () => {
    expect(lineMatchesTarget(shirt, { kind: "all" })).toBe(true);
    expect(lineMatchesTarget(shirt, { kind: "products", productIds: ["shirt"] })).toBe(true);
    expect(lineMatchesTarget(mug, { kind: "products", productIds: ["shirt"] })).toBe(false);
    expect(lineMatchesTarget(mug, { kind: "categories", categoryIds: ["kitchen", "x"] })).toBe(
      true,
    );
    expect(lineMatchesTarget(shirt, { kind: "categories", categoryIds: ["kitchen"] })).toBe(false);
  });
});

describe("rule validation", () => {
  it("accepts well-formed rules", () => {
    expect(() =>
      validatePromotionRule({ type: "percentage", basisPoints: 1500, target: { kind: "all" } }),
    ).not.toThrow();
    expect(() => validatePromotionRule({ type: "free_shipping" })).not.toThrow();
  });

  it.each([
    { type: "percentage", basisPoints: 0, target: { kind: "all" } },
    { type: "percentage", basisPoints: 10_001, target: { kind: "all" } },
    { type: "fixed", amount: money(0), target: { kind: "all" } },
    {
      type: "buy_x_get_y",
      buyQuantity: 0,
      getQuantity: 1,
      discountBasisPoints: 10_000,
      target: { kind: "all" },
    },
    {
      type: "buy_x_get_y",
      buyQuantity: 2,
      getQuantity: 1,
      discountBasisPoints: 0,
      target: { kind: "all" },
    },
    {
      type: "buy_x_get_y",
      buyQuantity: 2,
      getQuantity: 1,
      discountBasisPoints: 10_000,
      maxApplications: 0,
      target: { kind: "all" },
    },
    { type: "percentage", basisPoints: 100, target: { kind: "products", productIds: [] } },
    { type: "fixed", amount: money(10), target: { kind: "categories", categoryIds: [] } },
  ] as const)("rejects invalid rule %#", (rule) => {
    expect(() => validatePromotionRule(rule)).toThrow(InvalidPromotionError);
  });
});

describe("rule discounts", () => {
  const lines = [shirt, mug];
  const remaining = [money(4000), money(1000)];

  it("applies a percentage to matching lines", () => {
    const d = computeRuleDiscounts(
      {
        type: "percentage",
        basisPoints: 2500,
        target: { kind: "categories", categoryIds: ["apparel"] },
      },
      lines,
      remaining,
    );
    expect(amounts(d)).toEqual([1000, 0]);
  });

  it("allocates a fixed discount proportionally and caps it at the matched total", () => {
    expect(
      amounts(
        computeRuleDiscounts(
          { type: "fixed", amount: money(500), target: { kind: "all" } },
          lines,
          remaining,
        ),
      ),
    ).toEqual([400, 100]);
    expect(
      amounts(
        computeRuleDiscounts(
          { type: "fixed", amount: money(5000), target: { kind: "products", productIds: ["mug"] } },
          lines,
          remaining,
        ),
      ),
    ).toEqual([0, 1000]);
  });

  it("gives nothing when nothing matches", () => {
    expect(
      amounts(
        computeRuleDiscounts(
          { type: "fixed", amount: money(500), target: { kind: "products", productIds: ["nope"] } },
          lines,
          remaining,
        ),
      ),
    ).toEqual([0, 0]);
  });

  it("buy 2 get 1 free rewards the cheapest unit in each group", () => {
    const d = computeRuleDiscounts(
      {
        type: "buy_x_get_y",
        buyQuantity: 2,
        getQuantity: 1,
        discountBasisPoints: 10_000,
        target: { kind: "all" },
      },
      lines,
      remaining,
    );
    expect(amounts(d)).toEqual([0, 1000]);
  });

  it("buy X get Y only counts complete groups and respects max applications", () => {
    const socks = line({ productId: "socks", unitPrice: money(500), quantity: 7 });
    const rule = {
      type: "buy_x_get_y" as const,
      buyQuantity: 1,
      getQuantity: 1,
      discountBasisPoints: 5000,
      target: { kind: "all" as const },
    };
    expect(amounts(computeRuleDiscounts(rule, [socks], [money(3500)]))).toEqual([750]);
    expect(
      amounts(computeRuleDiscounts({ ...rule, maxApplications: 1 }, [socks], [money(3500)])),
    ).toEqual([250]);
  });

  it("buy X get Y groups expensive items with expensive items", () => {
    const a = line({ productId: "a", unitPrice: money(1000), quantity: 3 });
    const b = line({ productId: "b", unitPrice: money(100), quantity: 3 });
    const rule = {
      type: "buy_x_get_y" as const,
      buyQuantity: 2,
      getQuantity: 1,
      discountBasisPoints: 10_000,
      target: { kind: "all" as const },
    };
    expect(amounts(computeRuleDiscounts(rule, [a, b], [money(3000), money(300)]))).toEqual([
      1000, 100,
    ]);
  });

  it("never discounts more than what remains on a line", () => {
    const rule = {
      type: "buy_x_get_y" as const,
      buyQuantity: 1,
      getQuantity: 1,
      discountBasisPoints: 10_000,
      target: { kind: "all" as const },
    };
    const pair = line({ productId: "p", unitPrice: money(1000), quantity: 2 });
    expect(amounts(computeRuleDiscounts(rule, [pair], [money(300)]))).toEqual([300]);
  });
});

describe("applyPromotions", () => {
  const tenOff = promo({
    id: "ten-pct",
    rule: { type: "percentage", basisPoints: 1000, target: { kind: "all" } },
    priority: 10,
  });
  const fiveDollars = promo({
    id: "five-off",
    code: "five",
    rule: { type: "fixed", amount: money(500), target: { kind: "all" } },
    priority: 20,
  });

  it("returns zero discounts with no promotions", () => {
    const r = applyPromotions([shirt, mug], [], { now: NOW });
    expect(amounts(r.lineDiscounts)).toEqual([0, 0]);
    expect(r.totalDiscount).toEqual(money(0));
    expect(r.applied).toEqual([]);
    expect(r.freeShipping).toBe(false);
  });

  it("applies automatic promotions without a code", () => {
    const r = applyPromotions([shirt, mug], [tenOff], { now: NOW });
    expect(r.totalDiscount).toEqual(money(500));
    expect(r.applied.map((a) => a.promotionId)).toEqual(["ten-pct"]);
  });

  it("requires the code for coded promotions and matches it case-insensitively", () => {
    expect(applyPromotions([shirt, mug], [fiveDollars], { now: NOW }).applied).toEqual([]);
    const r = applyPromotions([shirt, mug], [fiveDollars], { now: NOW, codes: [" Five "] });
    expect(r.applied).toEqual([
      {
        promotionId: "five-off",
        name: "Promo five-off",
        code: "FIVE",
        amount: money(500),
        freeShipping: false,
      },
    ]);
  });

  it("compounds stackable promotions in priority order", () => {
    // 10% of 5000 = 500, then $5 off the remaining 4500.
    const r = applyPromotions([shirt, mug], [fiveDollars, tenOff], { now: NOW, codes: ["FIVE"] });
    expect(r.applied.map((a) => a.promotionId)).toEqual(["ten-pct", "five-off"]);
    expect(r.totalDiscount).toEqual(money(1000));
    expect(amounts(r.lineDiscounts)).toEqual([800, 200]);
  });

  it("produces a different total when priorities flip, proving order matters", () => {
    const pctLast = { ...tenOff, priority: 30 };
    const r = applyPromotions([shirt, mug], [fiveDollars, pctLast], { now: NOW, codes: ["FIVE"] });
    expect(r.applied.map((a) => a.promotionId)).toEqual(["five-off", "ten-pct"]);
    expect(r.totalDiscount).toEqual(money(950));
  });

  it("picks a better exclusive promotion over the stackable combination", () => {
    const vip = promo({
      id: "vip",
      code: "VIP30",
      stacking: "exclusive",
      rule: { type: "percentage", basisPoints: 3000, target: { kind: "all" } },
    });
    const r = applyPromotions([shirt, mug], [tenOff, fiveDollars, vip], {
      now: NOW,
      codes: ["FIVE", "VIP30"],
    });
    expect(r.applied.map((a) => a.promotionId)).toEqual(["vip"]);
    expect(r.totalDiscount).toEqual(money(1500));
    expect(r.rejected).toEqual([
      { promotionId: "five-off", code: "FIVE", reason: "not_combinable" },
    ]);
  });

  it("keeps the stackable combination when it beats the exclusive", () => {
    const weak = promo({
      id: "weak",
      code: "WEAK",
      stacking: "exclusive",
      rule: { type: "fixed", amount: money(100), target: { kind: "all" } },
    });
    const r = applyPromotions([shirt, mug], [tenOff, weak], { now: NOW, codes: ["weak"] });
    expect(r.applied.map((a) => a.promotionId)).toEqual(["ten-pct"]);
    expect(r.rejected).toEqual([{ promotionId: "weak", code: "WEAK", reason: "not_combinable" }]);
  });

  it("prefers free shipping when discounts tie", () => {
    const ship = promo({ id: "ship", stacking: "exclusive", rule: { type: "free_shipping" } });
    const r = applyPromotions([shirt], [ship], { now: NOW });
    expect(r.freeShipping).toBe(true);
    expect(r.applied[0]?.freeShipping).toBe(true);
  });

  it("combines free shipping with stackable discounts", () => {
    const ship = promo({ id: "ship", rule: { type: "free_shipping" } });
    const r = applyPromotions([shirt, mug], [tenOff, ship], { now: NOW });
    expect(r.freeShipping).toBe(true);
    expect(r.totalDiscount).toEqual(money(500));
  });

  it("reports why coded promotions were not applied", () => {
    const base = {
      rule: { type: "percentage" as const, basisPoints: 1000, target: { kind: "all" as const } },
    };
    const promos = [
      promo({ id: "off", code: "OFF", active: false, ...base }),
      promo({ id: "soon", code: "SOON", startsAt: new Date("2026-04-01T00:00:00Z"), ...base }),
      promo({ id: "old", code: "OLD", endsAt: new Date("2026-03-15T12:00:00Z"), ...base }),
      promo({ id: "used", code: "USED", maxRedemptions: 10, redemptionCount: 10, ...base }),
      promo({ id: "big", code: "BIG", minSubtotal: money(100_000), ...base }),
      promo({
        id: "mugs",
        code: "MUGS",
        rule: {
          type: "percentage",
          basisPoints: 1000,
          target: { kind: "categories", categoryIds: ["none"] },
        },
      }),
    ];
    const r = applyPromotions([shirt, mug], promos, {
      now: NOW,
      codes: ["off", "soon", "old", "used", "big", "mugs", "bogus"],
    });
    expect(r.applied).toEqual([]);
    expect(Object.fromEntries(r.rejected.map((x) => [x.code, x.reason]))).toEqual({
      OFF: "inactive",
      SOON: "not_started",
      OLD: "expired",
      USED: "redemption_limit_reached",
      BIG: "min_subtotal_not_met",
      MUGS: "not_applicable",
      BOGUS: "unknown_code",
    });
  });

  it("ignores ineligible automatic promotions quietly", () => {
    const expired = { ...tenOff, endsAt: new Date("2026-01-01T00:00:00Z") };
    const r = applyPromotions([shirt], [expired], { now: NOW });
    expect(r.applied).toEqual([]);
    expect(r.rejected).toEqual([]);
  });

  it("caps combined discounts at the line subtotal", () => {
    const all = promo({
      id: "all",
      priority: 1,
      rule: { type: "percentage", basisPoints: 10_000, target: { kind: "all" } },
    });
    const r = applyPromotions([mug], [all, fiveDollars], { now: NOW, codes: ["five"] });
    expect(r.totalDiscount).toEqual(money(1000));
    expect(r.applied.map((a) => a.promotionId)).toEqual(["all"]);
  });

  it("is deterministic regardless of input order", () => {
    const a = applyPromotions([shirt, mug], [tenOff, fiveDollars], { now: NOW, codes: ["five"] });
    const b = applyPromotions([shirt, mug], [fiveDollars, tenOff], { now: NOW, codes: ["five"] });
    expect(a).toEqual(b);
  });

  it("normalizes codes", () => {
    expect(normalizeCode("  spring25 ")).toBe("SPRING25");
  });
});
