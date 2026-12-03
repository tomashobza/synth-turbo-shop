import { ORDER_STATUSES, ORDER_STATUS_LABELS, formatMoney } from "@turbo-shop/core";
import { listInventory, listOrders, orderStats } from "@turbo-shop/db";
import { Card, DataTable, OrderStatusBadge, StockBadge } from "@turbo-shop/ui";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/session";

function daysAgo(days: number): Date {
  return new Date(Date.now() - days * 86_400_000);
}

export default async function DashboardPage() {
  await requireAdmin();
  const since = daysAgo(30);
  const [stats, lowStock, recent] = await Promise.all([
    orderStats(db(), since),
    listInventory(db(), { lowStockOnly: true }),
    listOrders(db(), { pageSize: 5 }),
  ]);
  return (
    <>
      <div className="page-head">
        <h1>Dashboard</h1>
      </div>
      <div className="stats">
        <Card>
          <div className="muted small">Revenue (30 days)</div>
          <div className="stat__value" data-testid="revenue">
            {formatMoney(stats.revenueSince)}
          </div>
        </Card>
        <Card>
          <div className="muted small">Paid orders (30 days)</div>
          <div className="stat__value">{stats.paidOrdersSince}</div>
        </Card>
        {ORDER_STATUSES.filter((s) => stats.byStatus[s]).map((s) => (
          <Card key={s}>
            <div className="muted small">{ORDER_STATUS_LABELS[s]}</div>
            <div className="stat__value">{stats.byStatus[s]}</div>
          </Card>
        ))}
      </div>
      <h2>Recent orders</h2>
      <DataTable
        rows={recent.items}
        rowKey={(o) => o.id}
        empty="No orders yet"
        columns={[
          {
            key: "n",
            header: "Order",
            cell: (o) => <Link href={`/orders/${o.id}`}>{o.number}</Link>,
          },
          { key: "e", header: "Customer", cell: (o) => o.email },
          { key: "s", header: "Status", cell: (o) => <OrderStatusBadge status={o.status} /> },
          { key: "t", header: "Total", align: "right", cell: (o) => formatMoney(o.total) },
        ]}
      />
      <h2>Low stock</h2>
      <DataTable
        rows={lowStock}
        rowKey={(r) => r.productId}
        empty="Everything is well stocked"
        columns={[
          {
            key: "n",
            header: "Product",
            cell: (r) => <Link href={`/products/${r.productId}`}>{r.name}</Link>,
          },
          { key: "sku", header: "SKU", cell: (r) => r.sku },
          { key: "a", header: "Available", align: "right", cell: (r) => r.available },
          { key: "s", header: "Status", cell: (r) => <StockBadge status={r.status} /> },
        ]}
      />
    </>
  );
}
