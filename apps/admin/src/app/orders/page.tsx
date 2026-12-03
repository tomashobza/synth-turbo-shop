import { ORDER_STATUSES, ORDER_STATUS_LABELS, formatMoney, isOrderStatus } from "@turbo-shop/core";
import { listOrders } from "@turbo-shop/db";
import { Button, DataTable, OrderStatusBadge, Pagination } from "@turbo-shop/ui";
import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Orders" };

type Search = Promise<{ status?: string; q?: string; page?: string }>;

export default async function OrdersPage({ searchParams }: { searchParams: Search }) {
  await requireAdmin();
  const sp = await searchParams;
  const status = sp.status && isOrderStatus(sp.status) ? sp.status : undefined;
  const q = sp.q?.trim() ?? "";
  const page = Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1);
  const result = await listOrders(db(), { status, q, page, pageSize: 25 });
  const href = (p: number) =>
    `/orders?${new URLSearchParams({ ...(status ? { status } : {}), ...(q ? { q } : {}), page: String(p) })}`;
  return (
    <>
      <h1>Orders</h1>
      <form className="filters" method="get" role="search">
        <label className="ts-visually-hidden" htmlFor="status">
          Status
        </label>
        <select id="status" name="status" className="ts-input" defaultValue={status ?? ""}>
          <option value="">All statuses</option>
          {ORDER_STATUSES.map((s) => (
            <option key={s} value={s}>
              {ORDER_STATUS_LABELS[s]}
            </option>
          ))}
        </select>
        <label className="ts-visually-hidden" htmlFor="q">
          Search orders
        </label>
        <input
          id="q"
          name="q"
          className="ts-input"
          type="search"
          defaultValue={q}
          placeholder="Order number or email"
        />
        <Button type="submit" variant="secondary">
          Filter
        </Button>
      </form>
      <DataTable
        caption={`${result.total} orders`}
        rows={result.items}
        rowKey={(o) => o.id}
        empty="No orders match"
        columns={[
          {
            key: "n",
            header: "Order",
            cell: (o) => <Link href={`/orders/${o.id}`}>{o.number}</Link>,
          },
          { key: "d", header: "Placed", cell: (o) => o.createdAt.toISOString().slice(0, 10) },
          { key: "e", header: "Customer", cell: (o) => o.email },
          { key: "i", header: "Items", align: "right", cell: (o) => o.itemCount },
          { key: "s", header: "Status", cell: (o) => <OrderStatusBadge status={o.status} /> },
          { key: "t", header: "Total", align: "right", cell: (o) => formatMoney(o.total) },
        ]}
      />
      <Pagination page={result.page} pageCount={result.pageCount} hrefForPage={href} />
    </>
  );
}
