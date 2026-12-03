import { DEFAULT_SHIPPING_RATES, formatMoney, supportedCountries } from "@turbo-shop/core";
import { priceCart } from "@turbo-shop/db";
import { Card } from "@turbo-shop/ui";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { CheckoutForm } from "@/components/checkout-form";
import { OrderSummary } from "@/components/order-summary";
import { getCurrentCart } from "@/lib/cart";
import { db } from "@/lib/db";
import { COUNTRY_NAMES } from "@/lib/format";
import { getCurrentUser } from "@/lib/session";

export const metadata: Metadata = { title: "Checkout" };

export default async function CheckoutPage() {
  const [cart, user] = await Promise.all([getCurrentCart(), getCurrentUser()]);
  if (!cart || cart.items.length === 0) redirect("/cart");
  const { quote, stockIssues } = await priceCart(db(), cart);
  if (stockIssues.length > 0) redirect("/cart");

  return (
    <>
      <h1>Checkout</h1>
      <div className="two-col">
        <CheckoutForm
          defaultEmail={user?.email ?? ""}
          defaultName={user?.name ?? ""}
          countries={supportedCountries().map((c) => ({ value: c, label: COUNTRY_NAMES[c] ?? c }))}
          shippingOptions={DEFAULT_SHIPPING_RATES.map((r) => ({
            method: r.method,
            label: r.label,
            price: formatMoney(r.price),
            days: `${r.estimatedDays[0]}–${r.estimatedDays[1]} business days`,
          }))}
        />
        <Card>
          <h2>Order summary</h2>
          <ul className="order-items">
            {quote.lines.map((l) => (
              <li key={l.productId}>
                <span>
                  {l.name} × {l.quantity}
                </span>
                <span>{formatMoney(l.total)}</span>
              </li>
            ))}
          </ul>
          <OrderSummary quote={quote} taxPending />
        </Card>
      </div>
    </>
  );
}
