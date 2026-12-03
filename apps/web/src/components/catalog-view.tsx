import { PRODUCT_SORTS, type Page, type Product } from "@turbo-shop/db";
import { Button, EmptyState, Pagination } from "@turbo-shop/ui";
import { type CatalogParams, SORT_LABELS, catalogHref } from "@/lib/catalog-params";
import { pluralize } from "@/lib/format";
import { ProductGrid } from "./product-card";

export function CatalogView({
  title,
  description,
  basePath,
  params,
  page,
}: {
  title: string;
  description?: string;
  basePath: string;
  params: CatalogParams;
  page: Page<Product>;
}) {
  return (
    <section>
      <header className="page-header">
        <h1>{title}</h1>
        {description ? <p className="muted">{description}</p> : null}
      </header>
      <form className="catalog-filters" action={basePath} method="get" role="search">
        <label className="ts-visually-hidden" htmlFor="catalog-q">
          Search products
        </label>
        <input
          id="catalog-q"
          className="ts-input"
          type="search"
          name="q"
          defaultValue={params.q}
          placeholder="Search products"
        />
        <label className="ts-visually-hidden" htmlFor="catalog-sort">
          Sort by
        </label>
        <select id="catalog-sort" className="ts-input" name="sort" defaultValue={params.sort ?? ""}>
          <option value="">Sort: default</option>
          {PRODUCT_SORTS.map((s) => (
            <option key={s} value={s}>
              {SORT_LABELS[s]}
            </option>
          ))}
        </select>
        <label className="inline-check">
          <input type="checkbox" name="inStock" value="1" defaultChecked={params.inStock} /> In
          stock only
        </label>
        <Button type="submit" variant="secondary">
          Apply
        </Button>
      </form>
      <p className="muted" aria-live="polite" data-testid="result-count">
        {pluralize(page.total, "product")}
        {params.q ? ` matching “${params.q}”` : ""}
      </p>
      {page.items.length === 0 ? (
        <EmptyState
          title="No products found"
          description="Try a different search or browse all categories."
        />
      ) : (
        <ProductGrid products={page.items} />
      )}
      <Pagination
        page={page.page}
        pageCount={page.pageCount}
        hrefForPage={(p) => catalogHref(basePath, { ...params, page: p })}
      />
    </section>
  );
}
