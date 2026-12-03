import { formatMoney } from "@turbo-shop/core";
import type { Order } from "@turbo-shop/db";
import { Card, OrderStatusBadge } from "@turbo-shop/ui";
import { COUNTRY_NAMES, formatDate } from "@/lib/format";
import { OrderSummary } from "./order-summary";

export function OrderDetails({ order }: { order: Order }) {
  const a = order.address;
  return (
    <div className="two-col">
      <section aria-label="Items">
        <p>
          Order <strong data-testid="order-number">{order.number}</strong> · placed{" "}
          {formatDate(order.createdAt)} · <OrderStatusBadge status={order.status} />
        </p>
        <ul className="order-items">
          {order.items.map((i) => (
            <li key={i.id}>
              <span>
                {i.name} × {i.quantity}
              </span>
              <span>{formatMoney(i.total)}</span>
            </li>
          ))}
        </ul>
        {order.promotions.length > 0 ? (
          <p className="small">
            Promotions: {order.promotions.map((p) => p.code ?? p.name).join(", ")}
          </p>
        ) : null}
        <h2>Shipping to</h2>
        <address>
          {a.name}
          <br />
          {a.line1}
          {a.line2 ? (
            <>
              <br />
              {a.line2}
            </>
          ) : null}
          <br />
          {a.city}
          {a.region ? `, ${a.region}` : ""} {a.postalCode}
          <br />
          {COUNTRY_NAMES[a.country] ?? a.country}
        </address>
        <p className="muted small">
          {order.shippingMethod === "express" ? "Express" : "Standard"} shipping
          {order.payment.last4
            ? ` · Paid with ${order.payment.brand} ending ${order.payment.last4}`
            : ""}
        </p>
      </section>
      <Card>
        <OrderSummary quote={order} />
      </Card>
    </div>
  );
}
