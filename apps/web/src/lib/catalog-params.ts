import { PRODUCT_SORTS, type ProductSort } from "@turbo-shop/db";

export interface CatalogParams {
  q: string;
  sort: ProductSort | undefined;
  page: number;
  inStock: boolean;
}

type RawParams = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export function parseCatalogParams(raw: RawParams): CatalogParams {
  const q = (first(raw.q) ?? "").trim().slice(0, 100);
  const sortRaw = first(raw.sort);
  const sort = PRODUCT_SORTS.find((s) => s === sortRaw);
  const pageNum = Number.parseInt(first(raw.page) ?? "1", 10);
  return {
    q,
    sort,
    page: Number.isFinite(pageNum) && pageNum > 0 ? Math.min(pageNum, 1000) : 1,
    inStock: first(raw.inStock) === "1",
  };
}

/** Builds a catalog URL, dropping defaults so links stay short and cacheable. */
export function catalogHref(base: string, params: Partial<CatalogParams>): string {
  const search = new URLSearchParams();
  if (params.q) search.set("q", params.q);
  if (params.sort) search.set("sort", params.sort);
  if (params.inStock) search.set("inStock", "1");
  if (params.page && params.page > 1) search.set("page", String(params.page));
  const qs = search.toString();
  return qs ? `${base}?${qs}` : base;
}

export const SORT_LABELS: Record<ProductSort, string> = {
  relevance: "Best match",
  newest: "Newest",
  price_asc: "Price: low to high",
  price_desc: "Price: high to low",
  name: "Name",
};
