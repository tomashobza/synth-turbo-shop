import { formatMoney } from "@turbo-shop/core";
import { searchProducts } from "@turbo-shop/db";
import { Alert, Badge, DataTable, LinkButton, Pagination } from "@turbo-shop/ui";
import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Products" };

type Search = Promise<{ q?: string; page?: string; deleted?: string }>;

export default async function ProductsPage({ searchParams }: { searchParams: Search }) {
  await requireAdmin();
  const sp = await searchParams;
  const q = sp.q?.trim() ?? "";
  const page = Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1);
  const result = await searchProducts(db(), {
    q,
    page,
    pageSize: 25,
    includeInactive: true,
    sort: q ? "relevance" : "name",
  });
  return (
    <>
      <div className="page-head">
        <h1>Products</h1>
        <LinkButton href="/products/new">New product</LinkButton>
      </div>
      {sp.deleted ? <Alert tone="success">Product deleted.</Alert> : null}
      <form className="filters" method="get" role="search">
        <label className="ts-visually-hidden" htmlFor="q">
          Search products
        </label>
        <input
          id="q"
          className="ts-input"
          name="q"
          type="search"
          defaultValue={q}
          placeholder="Name or SKU"
        />
      </form>
      <DataTable
        caption={`${result.total} products`}
        rows={result.items}
        rowKey={(p) => p.id}
        empty="No products match"
        columns={[
          {
            key: "name",
            header: "Name",
            cell: (p) => <Link href={`/products/${p.id}`}>{p.name}</Link>,
          },
          { key: "sku", header: "SKU", cell: (p) => p.sku },
          { key: "cat", header: "Category", cell: (p) => p.categoryName ?? "—" },
          { key: "price", header: "Price", align: "right", cell: (p) => formatMoney(p.price) },
          { key: "stock", header: "Available", align: "right", cell: (p) => p.stock.available },
          {
            key: "state",
            header: "Status",
            cell: (p) => (p.active ? <Badge tone="success">Active</Badge> : <Badge>Hidden</Badge>),
          },
        ]}
      />
      <Pagination
        page={result.page}
        pageCount={result.pageCount}
        hrefForPage={(p) =>
          `/products?${new URLSearchParams({ ...(q ? { q } : {}), page: String(p) })}`
        }
      />
    </>
  );
}
