import { listCategories, searchProducts } from "@turbo-shop/db";
import type { Metadata } from "next";
import { PromotionForm } from "@/components/forms";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "New promotion" };

export default async function NewPromotionPage() {
  await requireAdmin();
  const [categories, products] = await Promise.all([
    listCategories(db()),
    searchProducts(db(), { includeInactive: true, pageSize: 100, sort: "name" }),
  ]);
  return (
    <>
      <h1>New promotion</h1>
      <PromotionForm
        categories={categories}
        products={products.items.map((p) => ({ id: p.id, name: p.name }))}
      />
    </>
  );
}
