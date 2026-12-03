import { getProductBySlug, getRelatedProducts } from "@turbo-shop/db";
import { Price, StockBadge } from "@turbo-shop/ui";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AddToCartForm } from "@/components/add-to-cart-form";
import { ProductGrid } from "@/components/product-card";
import { db } from "@/lib/db";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const product = await getProductBySlug(db(), (await params).slug);
  return product
    ? { title: product.name, description: product.description }
    : { title: "Not found" };
}

export default async function ProductPage({ params }: Props) {
  const product = await getProductBySlug(db(), (await params).slug);
  if (!product) notFound();
  const related = await getRelatedProducts(db(), product);
  return (
    <>
      <nav aria-label="Breadcrumb" className="breadcrumbs">
        <Link href="/products">Products</Link>
        {product.categorySlug ? (
          <>
            {" / "}
            <Link href={`/categories/${product.categorySlug}`}>{product.categoryName}</Link>
          </>
        ) : null}
      </nav>
      <article className="product-detail">
        <div className="product-detail__image" aria-hidden="true">
          {product.name.slice(0, 1)}
        </div>
        <div>
          <h1>{product.name}</h1>
          <p className="product-detail__price">
            <Price value={product.price} />
          </p>
          <StockBadge status={product.stock.status} available={product.stock.available} />
          <p>{product.description}</p>
          <p className="muted small">SKU {product.sku}</p>
          <AddToCartForm productId={product.id} maxQuantity={product.stock.available} />
        </div>
      </article>
      {related.length > 0 ? (
        <section className="section" aria-labelledby="related-heading">
          <h2 id="related-heading">You might also like</h2>
          <ProductGrid products={related} />
        </section>
      ) : null}
    </>
  );
}
