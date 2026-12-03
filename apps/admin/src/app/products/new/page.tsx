import { listCategories } from "@turbo-shop/db";
import type { Metadata } from "next";
import { ProductForm } from "@/components/forms";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "New product" };

export default async function NewProductPage() {
  await requireAdmin();
  const categories = await listCategories(db());
  return (
    <>
      <h1>New product</h1>
      <ProductForm categories={categories} />
    </>
  );
}
