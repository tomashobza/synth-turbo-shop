import { type CartLine, assertValidCart, lineSubtotal } from "./cart.js";
import { type Currency, type Money, add, money, subtract, sum, zero } from "./money.js";
import {
  type AppliedPromotion,
  type Promotion,
  type RejectedPromotion,
  applyPromotions,
} from "./promotions.js";
import {
  DEFAULT_SHIPPING_RATES,
  type ShippingMethod,
  type ShippingRate,
  findShippingRate,
  shippingCost,
} from "./shipping.js";
import {
  type Address,
  DEFAULT_TAX_TABLE,
  type TaxJurisdiction,
  computeTax,
  resolveJurisdiction,
} from "./tax.js";

export interface QuoteInput {
  readonly lines: readonly CartLine[];
  readonly promotions?: readonly Promotion[];
  readonly codes?: readonly string[];
  readonly now?: Date;
  /** Without an address tax is not computed yet (cart page before checkout). */
  readonly address?: Address | null;
  readonly shippingMethod?: ShippingMethod;
  readonly taxTable?: readonly TaxJurisdiction[];
  readonly shippingRates?: readonly ShippingRate[];
}

export interface QuotedLine {
  readonly productId: string;
  readonly sku: string;
  readonly name: string;
  readonly quantity: number;
  readonly unitPrice: Money;
  readonly subtotal: Money;
  readonly discount: Money;
  readonly total: Money;
  readonly tax: Money;
}

export interface Quote {
  readonly currency: Currency;
  readonly lines: readonly QuotedLine[];
  readonly subtotal: Money;
  readonly discount: Money;
  readonly shipping: Money;
  readonly shippingDiscount: Money;
  readonly tax: Money;
  readonly taxInclusive: boolean;
  readonly jurisdiction: string | null;
  readonly total: Money;
  readonly appliedPromotions: readonly AppliedPromotion[];
  readonly rejectedPromotions: readonly RejectedPromotion[];
}

export function quoteOrder(input: QuoteInput): Quote {
  const currency = assertValidCart(input.lines) ?? "USD";
  const now = input.now ?? new Date();
  const promo = applyPromotions(input.lines, input.promotions ?? [], {
    now,
    codes: input.codes ?? [],
  });
  const jurisdiction = input.address
    ? resolveJurisdiction(input.address, input.taxTable ?? DEFAULT_TAX_TABLE)
    : null;

  const lines: QuotedLine[] = input.lines.map((line, i) => {
    const subtotal = lineSubtotal(line);
    const discount = promo.lineDiscounts[i] ?? zero(currency);
    const total = subtract(subtotal, discount);
    const tax = jurisdiction
      ? computeTax(
          total,
          jurisdiction.rates[line.taxCategory ?? "standard"],
          jurisdiction.inclusive,
        )
      : zero(currency);
    return {
      productId: line.productId,
      sku: line.sku,
      name: line.name,
      quantity: line.quantity,
      unitPrice: line.unitPrice,
      subtotal,
      discount,
      total,
      tax,
    };
  });

  const subtotal = sum(
    lines.map((l) => l.subtotal),
    currency,
  );
  const discount = sum(
    lines.map((l) => l.discount),
    currency,
  );
  const merchandise = subtract(subtotal, discount);

  let shipping = zero(currency);
  let shippingDiscount = zero(currency);
  if (lines.length > 0) {
    const rate = findShippingRate(
      input.shippingMethod ?? "standard",
      input.shippingRates ?? DEFAULT_SHIPPING_RATES,
    );
    const cost = shippingCost(rate, merchandise, promo.freeShipping);
    shipping = money(cost.cost.amount, currency);
    shippingDiscount = money(cost.discount.amount, currency);
  }
  const shippingNet = subtract(shipping, shippingDiscount);

  let tax = sum(
    lines.map((l) => l.tax),
    currency,
  );
  if (jurisdiction?.taxShipping) {
    tax = add(tax, computeTax(shippingNet, jurisdiction.rates.standard, jurisdiction.inclusive));
  }
  const inclusive = jurisdiction?.inclusive ?? false;
  const total = add(add(merchandise, shippingNet), inclusive ? zero(currency) : tax);

  return {
    currency,
    lines,
    subtotal,
    discount,
    shipping,
    shippingDiscount,
    tax,
    taxInclusive: inclusive,
    jurisdiction: jurisdiction?.name ?? null,
    total,
    appliedPromotions: promo.applied,
    rejectedPromotions: promo.rejected,
  };
}
