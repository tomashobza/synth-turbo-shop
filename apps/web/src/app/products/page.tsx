import { searchProducts } from "@turbo-shop/db";
import type { Metadata } from "next";
import { CatalogView } from "@/components/catalog-view";
import { parseCatalogParams } from "@/lib/catalog-params";
import { db } from "@/lib/db";

export const metadata: Metadata = { title: "All products" };

export default async function ProductsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = parseCatalogParams(await searchParams);
  const page = await searchProducts(db(), {
    q: params.q,
    sort: params.sort,
    page: params.page,
    inStockOnly: params.inStock,
  });
  return (
    <CatalogView
      title={params.q ? "Search results" : "All products"}
      basePath="/products"
      params={params}
      page={page}
    />
  );
}
