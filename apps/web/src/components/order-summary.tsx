import type { Money, Quote } from "@turbo-shop/core";
import { MoneySummary, type SummaryRow } from "@turbo-shop/ui";

interface Totals {
  subtotal: Money;
  discount: Money;
  shipping: Money;
  shippingDiscount: Money;
  tax: Money;
  taxInclusive: boolean;
  total: Money;
}

export function totalsRows(t: Totals, options: { taxPending?: boolean } = {}): SummaryRow[] {
  const rows: SummaryRow[] = [{ label: "Subtotal", value: t.subtotal }];
  if (t.discount.amount > 0) rows.push({ label: "Discounts", value: t.discount, negative: true });
  rows.push({
    label:
      t.shippingDiscount.amount >= t.shipping.amount && t.shipping.amount > 0
        ? "Shipping (free)"
        : "Shipping",
    value: { ...t.shipping, amount: t.shipping.amount - t.shippingDiscount.amount },
  });
  if (!options.taxPending) {
    rows.push({ label: t.taxInclusive ? "Included VAT" : "Tax", value: t.tax });
  }
  rows.push({
    label: options.taxPending ? "Estimated total" : "Total",
    value: t.total,
    emphasis: true,
  });
  return rows;
}

export function OrderSummary({
  quote,
  taxPending,
}: {
  quote: Quote | Totals;
  taxPending?: boolean;
}) {
  return (
    <div data-testid="order-summary">
      <MoneySummary rows={totalsRows(quote, { taxPending })} />
      {taxPending ? <p className="muted small">Tax is calculated at checkout.</p> : null}
    </div>
  );
}
