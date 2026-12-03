import { describe, expect, it } from "vitest";
import { InvalidCartError } from "../src/cart.js";
import { money } from "../src/money.js";
import { quoteOrder } from "../src/pricing.js";
import { UnsupportedDestinationError } from "../src/tax.js";
import { NOW, line, promo } from "./fixtures.js";

const book = line({
  productId: "book",
  unitPrice: money(2500),
  quantity: 1,
  taxCategory: "reduced",
});
const lamp = line({ productId: "lamp", unitPrice: money(4000), quantity: 1 });

describe("quoteOrder", () => {
  it("quotes an empty cart as zero with no shipping", () => {
    const q = quoteOrder({ lines: [] });
    expect(q.total).toEqual(money(0));
    expect(q.shipping).toEqual(money(0));
    expect(q.lines).toEqual([]);
  });

  it("quotes without tax when there is no address yet", () => {
    const q = quoteOrder({ lines: [lamp], now: NOW });
    expect(q.subtotal).toEqual(money(4000));
    expect(q.shipping).toEqual(money(599));
    expect(q.tax).toEqual(money(0));
    expect(q.jurisdiction).toBeNull();
    expect(q.total).toEqual(money(4599));
  });

  it("adds exclusive sales tax on discounted lines but not shipping in California", () => {
    const tenOff = promo({
      id: "p",
      rule: { type: "percentage", basisPoints: 1000, target: { kind: "all" } },
    });
    const q = quoteOrder({
      lines: [lamp],
      promotions: [tenOff],
      now: NOW,
      address: { country: "US", region: "CA" },
    });
    expect(q.discount).toEqual(money(400));
    // 7.25% of 36.00 = 2.61
    expect(q.tax).toEqual(money(261));
    expect(q.total).toEqual(money(3600 + 599 + 261));
    expect(q.lines[0]).toMatchObject({ total: money(3600), tax: money(261) });
  });

  it("taxes shipping where the jurisdiction requires it", () => {
    const q = quoteOrder({ lines: [lamp], now: NOW, address: { country: "US", region: "NY" } });
    // 4% of 40.00 = 1.60, plus 4% of 5.99 = 0.24
    expect(q.tax).toEqual(money(184));
    expect(q.total).toEqual(money(4000 + 599 + 184));
  });

  it("includes VAT in prices and does not add it to the total", () => {
    const q = quoteOrder({ lines: [book, lamp], now: NOW, address: { country: "DE" } });
    expect(q.taxInclusive).toBe(true);
    // reduced 7% inside 25.00 = 1.64; standard 19% inside 40.00 = 6.39; shipping 19% inside 5.99 = 0.96
    expect(q.lines.map((l) => l.tax.amount)).toEqual([164, 639]);
    expect(q.tax).toEqual(money(164 + 639 + 96));
    expect(q.total).toEqual(money(6500 + 599));
  });

  it("ships free over the threshold and with free-shipping promotions", () => {
    const big = line({ productId: "tv", unitPrice: money(8000) });
    expect(quoteOrder({ lines: [big], now: NOW }).shippingDiscount).toEqual(money(599));
    const ship = promo({ id: "ship", code: "SHIP", rule: { type: "free_shipping" } });
    const q = quoteOrder({ lines: [lamp], promotions: [ship], codes: ["ship"], now: NOW });
    expect(q.total).toEqual(money(4000));
    expect(q.appliedPromotions.map((a) => a.code)).toEqual(["SHIP"]);
  });

  it("uses the threshold after discounts, not before", () => {
    const big = line({ productId: "tv", unitPrice: money(8000) });
    const off = promo({
      id: "o",
      rule: { type: "fixed", amount: money(1000), target: { kind: "all" } },
    });
    const q = quoteOrder({ lines: [big], promotions: [off], now: NOW });
    expect(q.shippingDiscount).toEqual(money(0));
    expect(q.total).toEqual(money(7000 + 599));
  });

  it("charges express shipping", () => {
    const q = quoteOrder({ lines: [lamp], now: NOW, shippingMethod: "express" });
    expect(q.shipping).toEqual(money(1499));
  });

  it("surfaces rejected codes", () => {
    const q = quoteOrder({ lines: [lamp], codes: ["NOPE"], now: NOW });
    expect(q.rejectedPromotions).toEqual([
      { promotionId: null, code: "NOPE", reason: "unknown_code" },
    ]);
  });

  it("propagates invalid carts and destinations", () => {
    expect(() => quoteOrder({ lines: [line({ productId: "x", quantity: 0 })] })).toThrow(
      InvalidCartError,
    );
    expect(() => quoteOrder({ lines: [lamp], address: { country: "JP" } })).toThrow(
      UnsupportedDestinationError,
    );
  });

  it("keeps totals consistent: sum of line totals equals subtotal minus discount", () => {
    const promos = [
      promo({ id: "a", rule: { type: "percentage", basisPoints: 1337, target: { kind: "all" } } }),
      promo({ id: "b", rule: { type: "fixed", amount: money(777), target: { kind: "all" } } }),
      promo({
        id: "c",
        rule: {
          type: "buy_x_get_y",
          buyQuantity: 1,
          getQuantity: 1,
          discountBasisPoints: 2500,
          target: { kind: "all" },
        },
      }),
    ];
    for (let n = 1; n <= 30; n++) {
      const lines = [
        line({ productId: "a", unitPrice: money(99 * n + 1), quantity: (n % 4) + 1 }),
        line({ productId: "b", unitPrice: money(1234 + n), quantity: (n % 3) + 1 }),
      ];
      const q = quoteOrder({
        lines,
        promotions: promos,
        now: NOW,
        address: { country: "US", region: "TX" },
      });
      const lineTotals = q.lines.reduce((s, l) => s + l.total.amount, 0);
      expect(lineTotals).toBe(q.subtotal.amount - q.discount.amount);
      expect(q.lines.every((l) => l.total.amount >= 0)).toBe(true);
      expect(q.total.amount).toBe(
        lineTotals + q.shipping.amount - q.shippingDiscount.amount + q.tax.amount,
      );
    }
  });
});
