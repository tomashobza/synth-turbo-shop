import { getFeaturedProducts, listCategories } from "@turbo-shop/db";
import Link from "next/link";
import { ProductGrid } from "@/components/product-card";
import { db } from "@/lib/db";

export default async function HomePage() {
  const [featured, categories] = await Promise.all([
    getFeaturedProducts(db()),
    listCategories(db()),
  ]);
  return (
    <>
      <section className="hero">
        <h1>Considered goods for everyday life</h1>
        <p className="muted">
          Free standard shipping on orders over $75. New here? Use WELCOME10 for 10% off.
        </p>
        <Link href="/products" className="ts-btn ts-btn--primary ts-btn--lg">
          Shop everything
        </Link>
      </section>
      <section className="section" aria-labelledby="categories-heading">
        <h2 id="categories-heading">Shop by category</h2>
        <div className="category-tiles">
          {categories.map((c) => (
            <Link key={c.id} href={`/categories/${c.slug}`} className="category-tile">
              <strong>{c.name}</strong>
              <p className="muted small">{c.description}</p>
            </Link>
          ))}
        </div>
      </section>
      <section className="section" aria-labelledby="featured-heading">
        <h2 id="featured-heading">Featured</h2>
        <ProductGrid products={featured} />
      </section>
    </>
  );
}
