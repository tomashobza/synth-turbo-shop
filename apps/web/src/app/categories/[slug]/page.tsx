import { getCategoryBySlug, searchProducts } from "@turbo-shop/db";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CatalogView } from "@/components/catalog-view";
import { parseCatalogParams } from "@/lib/catalog-params";
import { db } from "@/lib/db";

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const category = await getCategoryBySlug(db(), (await params).slug);
  return { title: category?.name ?? "Category" };
}

export default async function CategoryPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const category = await getCategoryBySlug(db(), slug);
  if (!category) notFound();
  const query = parseCatalogParams(await searchParams);
  const page = await searchProducts(db(), {
    q: query.q,
    sort: query.sort,
    page: query.page,
    inStockOnly: query.inStock,
    categorySlug: category.slug,
  });
  return (
    <CatalogView
      title={category.name}
      description={category.description}
      basePath={`/categories/${category.slug}`}
      params={query}
      page={page}
    />
  );
}
