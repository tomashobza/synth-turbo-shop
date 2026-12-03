import { formatMoney } from "@turbo-shop/core";
import { listOrdersForUser } from "@turbo-shop/db";
import { Button, DataTable, EmptyState, OrderStatusBadge } from "@turbo-shop/ui";
import type { Metadata } from "next";
import Link from "next/link";
import { logoutAction } from "@/actions/auth";
import { db } from "@/lib/db";
import { formatDate, pluralize } from "@/lib/format";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Your account" };

export default async function AccountPage() {
  const user = await requireUser("/account");
  const orders = await listOrdersForUser(db(), user.id);
  return (
    <>
      <header className="page-header">
        <h1>Hello, {user.name}</h1>
        <p className="muted">Signed in as {user.email}</p>
        <form action={logoutAction}>
          <Button type="submit" variant="secondary" size="sm">
            Sign out
          </Button>
        </form>
      </header>
      <h2>Your orders</h2>
      {orders.length === 0 ? (
        <EmptyState
          title="No orders yet"
          description="When you place an order it will show up here."
        />
      ) : (
        <DataTable
          caption="Order history"
          rows={orders}
          rowKey={(o) => o.id}
          columns={[
            {
              key: "number",
              header: "Order",
              cell: (o) => <Link href={`/account/orders/${o.number}`}>{o.number}</Link>,
            },
            { key: "date", header: "Placed", cell: (o) => formatDate(o.createdAt) },
            { key: "items", header: "Items", cell: (o) => pluralize(o.itemCount, "item") },
            {
              key: "status",
              header: "Status",
              cell: (o) => <OrderStatusBadge status={o.status} />,
            },
            { key: "total", header: "Total", align: "right", cell: (o) => formatMoney(o.total) },
          ]}
        />
      )}
    </>
  );
}
