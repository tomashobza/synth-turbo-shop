import type { Product } from "@turbo-shop/db";
import { Price, StockBadge } from "@turbo-shop/ui";
import Link from "next/link";

export function ProductCard({ product }: { product: Product }) {
  return (
    <article className="product-card" data-testid="product-card">
      <Link href={`/products/${product.slug}`} className="product-card__link">
        <div className="product-card__image" aria-hidden="true">
          {product.name.slice(0, 1)}
        </div>
        <h3 className="product-card__name">{product.name}</h3>
      </Link>
      <div className="product-card__meta">
        <Price value={product.price} />
        {product.stock.status !== "in_stock" ? (
          <StockBadge status={product.stock.status} available={product.stock.available} />
        ) : null}
      </div>
    </article>
  );
}

export function ProductGrid({ products }: { products: Product[] }) {
  return (
    <div className="product-grid">
      {products.map((p) => (
        <ProductCard key={p.id} product={p} />
      ))}
    </div>
  );
}
