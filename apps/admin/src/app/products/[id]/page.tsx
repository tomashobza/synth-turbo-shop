import { getProductById, listAdjustments, listCategories } from "@turbo-shop/db";
import { Alert, Button, Card, DataTable, StockBadge } from "@turbo-shop/ui";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { deleteProductAction } from "@/actions/products";
import { ProductForm, StockAdjustForm } from "@/components/forms";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Edit product" };

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string }> };

export default async function EditProductPage({ params, searchParams }: Props) {
  await requireAdmin();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [product, categories, history] = await Promise.all([
    getProductById(db(), id),
    listCategories(db()),
    listAdjustments(db(), id),
  ]);
  if (!product) notFound();
  return (
    <>
      <div className="page-head">
        <h1>{product.name}</h1>
        <form action={deleteProductAction}>
          <input type="hidden" name="id" value={product.id} />
          <Button type="submit" variant="danger">
            Delete product
          </Button>
        </form>
      </div>
      {(await searchParams).saved ? <Alert tone="success">Product saved.</Alert> : null}
      <div className="detail-grid">
        <ProductForm product={product} categories={categories} />
        <Card>
          <h2>Stock</h2>
          <p>
            <StockBadge status={product.stock.status} available={product.stock.available} />
          </p>
          <p className="small">
            {product.stock.onHand} on hand · {product.stock.reserved} reserved ·{" "}
            {product.stock.available} available
          </p>
          <StockAdjustForm productId={product.id} label={product.name} />
          <h3>History</h3>
          <DataTable
            rows={history}
            rowKey={(h) => h.id}
            empty="No adjustments yet"
            columns={[
              {
                key: "d",
                header: "Change",
                align: "right",
                cell: (h) => (h.delta > 0 ? `+${h.delta}` : h.delta),
              },
              { key: "r", header: "Reason", cell: (h) => h.reason },
              {
                key: "t",
                header: "When",
                cell: (h) => h.createdAt.toISOString().slice(0, 16).replace("T", " "),
              },
            ]}
          />
        </Card>
      </div>
    </>
  );
}
