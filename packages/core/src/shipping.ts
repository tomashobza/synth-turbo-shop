import { type Money, money } from "./money.js";

export const SHIPPING_METHODS = ["standard", "express"] as const;
export type ShippingMethod = (typeof SHIPPING_METHODS)[number];

export interface ShippingRate {
  readonly method: ShippingMethod;
  readonly label: string;
  readonly price: Money;
  readonly estimatedDays: readonly [number, number];
  /** Orders at or above this merchandise total ship free with this method. */
  readonly freeOver?: Money;
}

export const DEFAULT_SHIPPING_RATES: readonly ShippingRate[] = [
  {
    method: "standard",
    label: "Standard",
    price: money(599),
    estimatedDays: [3, 5],
    freeOver: money(7500),
  },
  { method: "express", label: "Express", price: money(1499), estimatedDays: [1, 2] },
];

export function isShippingMethod(value: string): value is ShippingMethod {
  return (SHIPPING_METHODS as readonly string[]).includes(value);
}

export function findShippingRate(
  method: ShippingMethod,
  rates: readonly ShippingRate[] = DEFAULT_SHIPPING_RATES,
): ShippingRate {
  const rate = rates.find((r) => r.method === method);
  if (!rate) throw new RangeError(`Unknown shipping method: ${method}`);
  return rate;
}

/**
 * Shipping cost before promotions. Free-shipping promotions only ever cover
 * the standard method; express is always a paid upgrade.
 */
export function shippingCost(
  rate: ShippingRate,
  merchandiseTotal: Money,
  freeShippingPromotion: boolean,
): { cost: Money; discount: Money } {
  const free =
    (rate.freeOver !== undefined && merchandiseTotal.amount >= rate.freeOver.amount) ||
    (freeShippingPromotion && rate.method === "standard");
  return free
    ? { cost: rate.price, discount: rate.price }
    : { cost: rate.price, discount: money(0, rate.price.currency) };
}
