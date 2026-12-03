import { listInventory } from "@turbo-shop/db";
import { DataTable, StockBadge } from "@turbo-shop/ui";
import type { Metadata } from "next";
import Link from "next/link";
import { StockAdjustForm } from "@/components/forms";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Inventory" };

export default async function InventoryPage({
  searchParams,
}: {
  searchParams: Promise<{ low?: string }>;
}) {
  await requireAdmin();
  const lowOnly = (await searchParams).low === "1";
  const rows = await listInventory(db(), { lowStockOnly: lowOnly });
  return (
    <>
      <div className="page-head">
        <h1>Inventory</h1>
        <Link href={lowOnly ? "/inventory" : "/inventory?low=1"}>
          {lowOnly ? "Show all" : "Low stock only"}
        </Link>
      </div>
      <DataTable
        caption="Stock levels, least available first"
        rows={rows}
        rowKey={(r) => r.productId}
        columns={[
          {
            key: "n",
            header: "Product",
            cell: (r) => <Link href={`/products/${r.productId}`}>{r.name}</Link>,
          },
          { key: "sku", header: "SKU", cell: (r) => r.sku },
          { key: "h", header: "On hand", align: "right", cell: (r) => r.onHand },
          { key: "r", header: "Reserved", align: "right", cell: (r) => r.reserved },
          { key: "a", header: "Available", align: "right", cell: (r) => r.available },
          { key: "s", header: "Status", cell: (r) => <StockBadge status={r.status} /> },
          {
            key: "adj",
            header: "Adjust",
            cell: (r) => <StockAdjustForm productId={r.productId} label={r.name} />,
          },
        ]}
      />
    </>
  );
}
