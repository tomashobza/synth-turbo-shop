import { ORDER_STATUS_LABELS, allowedTransitions, formatMoney } from "@turbo-shop/core";
import { getOrderById } from "@turbo-shop/db";
import { Card, DataTable, MoneySummary, OrderStatusBadge } from "@turbo-shop/ui";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { TransitionButtons } from "@/components/forms";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Order" };

const ACTION_LABELS: Partial<Record<string, string>> = {
  fulfilled: "Mark shipped",
  delivered: "Mark delivered",
  cancelled: "Cancel order",
  refunded: "Mark refunded",
};

export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const order = await getOrderById(db(), id);
  if (!order) notFound();
  const a = order.address;
  const transitions = allowedTransitions(order.status)
    .filter((to) => ACTION_LABELS[to])
    .map((to) => ({ to, label: ACTION_LABELS[to] ?? ORDER_STATUS_LABELS[to] }));
  return (
    <>
      <div className="page-head">
        <h1>Order {order.number}</h1>
        <OrderStatusBadge status={order.status} />
      </div>
      <div className="detail-grid">
        <div>
          <DataTable
            rows={order.items}
            rowKey={(i) => i.id}
            columns={[
              { key: "n", header: "Item", cell: (i) => `${i.name} (${i.sku})` },
              { key: "q", header: "Qty", align: "right", cell: (i) => i.quantity },
              { key: "u", header: "Unit", align: "right", cell: (i) => formatMoney(i.unitPrice) },
              {
                key: "d",
                header: "Discount",
                align: "right",
                cell: (i) => formatMoney(i.discount),
              },
              { key: "t", header: "Total", align: "right", cell: (i) => formatMoney(i.total) },
            ]}
          />
          {transitions.length > 0 ? (
            <>
              <h2>Actions</h2>
              <TransitionButtons orderId={order.id} options={transitions} />
            </>
          ) : null}
        </div>
        <Card>
          <h2>Customer</h2>
          <p>
            {order.email}
            <br />
            {a.name}, {a.line1}
            {a.line2 ? `, ${a.line2}` : ""}, {a.city} {a.region ?? ""} {a.postalCode}, {a.country}
          </p>
          <p className="small muted">
            {order.shippingMethod} shipping · placed{" "}
            {order.createdAt.toISOString().slice(0, 16).replace("T", " ")} UTC
            {order.payment.chargeId ? ` · charge ${order.payment.chargeId}` : ""}
            {order.payment.error ? ` · ${order.payment.error}` : ""}
          </p>
          {order.promotions.length > 0 ? (
            <p className="small">
              Promotions:{" "}
              {order.promotions.map((p) => `${p.name} (−${formatMoney(p.amount)})`).join(", ")}
            </p>
          ) : null}
          <MoneySummary
            rows={[
              { label: "Subtotal", value: order.subtotal },
              { label: "Discounts", value: order.discount, negative: true },
              {
                label: "Shipping",
                value: {
                  ...order.shipping,
                  amount: order.shipping.amount - order.shippingDiscount.amount,
                },
              },
              { label: order.taxInclusive ? "Included VAT" : "Tax", value: order.tax },
              { label: "Total", value: order.total, emphasis: true },
            ]}
          />
        </Card>
      </div>
    </>
  );
}
