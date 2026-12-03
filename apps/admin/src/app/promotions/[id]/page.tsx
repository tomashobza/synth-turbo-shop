import { getPromotion, listCategories, searchProducts } from "@turbo-shop/db";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PromotionForm } from "@/components/forms";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Edit promotion" };

export default async function EditPromotionPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [promotion, categories, products] = await Promise.all([
    getPromotion(db(), id),
    listCategories(db()),
    searchProducts(db(), { includeInactive: true, pageSize: 100, sort: "name" }),
  ]);
  if (!promotion) notFound();
  return (
    <>
      <h1>Edit promotion</h1>
      <PromotionForm
        promotion={promotion}
        categories={categories}
        products={products.items.map((p) => ({ id: p.id, name: p.name }))}
      />
    </>
  );
}
