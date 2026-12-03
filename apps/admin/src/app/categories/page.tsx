import { listCategories } from "@turbo-shop/db";
import { DataTable } from "@turbo-shop/ui";
import type { Metadata } from "next";
import { CategoryForm } from "@/components/forms";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Categories" };

export default async function CategoriesPage() {
  await requireAdmin();
  const categories = await listCategories(db());
  return (
    <>
      <h1>Categories</h1>
      <DataTable
        rows={categories}
        rowKey={(c) => c.id}
        columns={[
          { key: "n", header: "Name", cell: (c) => c.name },
          { key: "s", header: "Slug", cell: (c) => c.slug },
          { key: "d", header: "Description", cell: (c) => c.description },
        ]}
      />
      <h2>New category</h2>
      <CategoryForm />
    </>
  );
}
