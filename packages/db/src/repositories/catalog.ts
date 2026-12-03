import {
  type CartLine,
  type Currency,
  type Money,
  type TaxCategory,
  money,
  stockStatus,
} from "@turbo-shop/core";
import { type SQL, and, asc, count, desc, eq, ilike, inArray, or, sql } from "drizzle-orm";
import type { Executor } from "../client.js";
import { type CategoryRow, type ProductRow, categories, inventory, products } from "../schema.js";

export interface Product {
  id: string;
  slug: string;
  sku: string;
  name: string;
  description: string;
  price: Money;
  categoryId: string | null;
  categorySlug: string | null;
  categoryName: string | null;
  imageUrl: string | null;
  taxCategory: TaxCategory;
  active: boolean;
  featured: boolean;
  stock: {
    onHand: number;
    reserved: number;
    available: number;
    status: ReturnType<typeof stockStatus>;
  };
  createdAt: Date;
  updatedAt: Date;
}

export type Category = Pick<CategoryRow, "id" | "slug" | "name" | "description" | "sortOrder">;

export const PRODUCT_SORTS = ["relevance", "newest", "price_asc", "price_desc", "name"] as const;
export type ProductSort = (typeof PRODUCT_SORTS)[number];

export interface ProductQuery {
  q?: string;
  categorySlug?: string;
  sort?: ProductSort;
  page?: number;
  pageSize?: number;
  includeInactive?: boolean;
  inStockOnly?: boolean;
}

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
}

const productColumns = {
  product: products,
  categorySlug: categories.slug,
  categoryName: categories.name,
  onHand: inventory.onHand,
  reserved: inventory.reserved,
};

type ProductSelection = {
  product: ProductRow;
  categorySlug: string | null;
  categoryName: string | null;
  onHand: number | null;
  reserved: number | null;
};

function toProduct(row: ProductSelection): Product {
  const onHand = row.onHand ?? 0;
  const reserved = row.reserved ?? 0;
  const level = { productId: row.product.id, onHand, reserved };
  return {
    id: row.product.id,
    slug: row.product.slug,
    sku: row.product.sku,
    name: row.product.name,
    description: row.product.description,
    price: money(row.product.priceAmount, row.product.currency as Currency),
    categoryId: row.product.categoryId,
    categorySlug: row.categorySlug,
    categoryName: row.categoryName,
    imageUrl: row.product.imageUrl,
    taxCategory: row.product.taxCategory,
    active: row.product.active,
    featured: row.product.featured,
    stock: {
      onHand,
      reserved,
      available: Math.max(0, onHand - reserved),
      status: stockStatus(level),
    },
    createdAt: row.product.createdAt,
    updatedAt: row.product.updatedAt,
  };
}

function baseProductQuery(db: Executor) {
  return db
    .select(productColumns)
    .from(products)
    .leftJoin(categories, eq(products.categoryId, categories.id))
    .leftJoin(inventory, eq(inventory.productId, products.id));
}

/**
 * Turns free text into a safe prefix tsquery ("lin sh" -> "lin:* & sh:*"),
 * so partially typed words still match.
 */
export function toPrefixTsQuery(input: string): string | null {
  const terms = input
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((t) => t.length > 0)
    .slice(0, 8);
  return terms.length === 0 ? null : terms.map((t) => `${t}:*`).join(" & ");
}

const searchVector = sql`to_tsvector('english', ${products.name} || ' ' || ${products.description})`;

export async function listCategories(db: Executor): Promise<Category[]> {
  return db
    .select({
      id: categories.id,
      slug: categories.slug,
      name: categories.name,
      description: categories.description,
      sortOrder: categories.sortOrder,
    })
    .from(categories)
    .orderBy(asc(categories.sortOrder), asc(categories.name));
}

export async function getCategoryBySlug(db: Executor, slug: string): Promise<Category | null> {
  const [row] = await db.select().from(categories).where(eq(categories.slug, slug)).limit(1);
  return row ?? null;
}

export async function createCategory(
  db: Executor,
  input: { slug: string; name: string; description?: string; sortOrder?: number },
): Promise<Category> {
  const [row] = await db.insert(categories).values(input).returning();
  return row!;
}

export async function searchProducts(
  db: Executor,
  query: ProductQuery = {},
): Promise<Page<Product>> {
  const pageSize = Math.min(Math.max(query.pageSize ?? 12, 1), 100);
  const page = Math.max(query.page ?? 1, 1);
  const filters: SQL[] = [];
  if (!query.includeInactive) filters.push(eq(products.active, true));
  if (query.categorySlug) filters.push(eq(categories.slug, query.categorySlug));
  if (query.inStockOnly)
    filters.push(sql`coalesce(${inventory.onHand} - ${inventory.reserved}, 0) > 0`);
  const tsQuery = query.q ? toPrefixTsQuery(query.q) : null;
  if (query.q?.trim()) {
    const like = `%${query.q.trim().replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
    const textMatch = tsQuery
      ? sql`${searchVector} @@ to_tsquery('english', ${tsQuery})`
      : undefined;
    const clause = or(textMatch, ilike(products.sku, like), ilike(products.name, like));
    if (clause) filters.push(clause);
  }
  const where = filters.length ? and(...filters) : undefined;

  const sort = query.sort ?? (tsQuery ? "relevance" : "newest");
  const orderBy: SQL[] = (() => {
    switch (sort) {
      case "price_asc":
        return [asc(products.priceAmount), asc(products.name)];
      case "price_desc":
        return [desc(products.priceAmount), asc(products.name)];
      case "name":
        return [asc(products.name)];
      case "relevance":
        return tsQuery
          ? [
              desc(sql`ts_rank(${searchVector}, to_tsquery('english', ${tsQuery}))`),
              asc(products.name),
            ]
          : [desc(products.featured), asc(products.name)];
      case "newest":
        return [desc(products.createdAt), asc(products.name)];
    }
  })();

  const [rows, [totalRow]] = await Promise.all([
    baseProductQuery(db)
      .where(where)
      .orderBy(...orderBy, asc(products.id))
      .limit(pageSize)
      .offset((page - 1) * pageSize),
    db
      .select({ value: count() })
      .from(products)
      .leftJoin(categories, eq(products.categoryId, categories.id))
      .leftJoin(inventory, eq(inventory.productId, products.id))
      .where(where),
  ]);
  const total = totalRow?.value ?? 0;
  return {
    items: rows.map(toProduct),
    total,
    page,
    pageSize,
    pageCount: Math.max(1, Math.ceil(total / pageSize)),
  };
}

export async function getFeaturedProducts(db: Executor, limit = 8): Promise<Product[]> {
  const rows = await baseProductQuery(db)
    .where(and(eq(products.active, true), eq(products.featured, true)))
    .orderBy(asc(products.name))
    .limit(limit);
  return rows.map(toProduct);
}

export async function getProductBySlug(
  db: Executor,
  slug: string,
  options: { includeInactive?: boolean } = {},
): Promise<Product | null> {
  const filters = [eq(products.slug, slug)];
  if (!options.includeInactive) filters.push(eq(products.active, true));
  const [row] = await baseProductQuery(db)
    .where(and(...filters))
    .limit(1);
  return row ? toProduct(row) : null;
}

export async function getProductById(db: Executor, id: string): Promise<Product | null> {
  const [row] = await baseProductQuery(db).where(eq(products.id, id)).limit(1);
  return row ? toProduct(row) : null;
}

export async function getProductsByIds(db: Executor, ids: readonly string[]): Promise<Product[]> {
  if (ids.length === 0) return [];
  const rows = await baseProductQuery(db).where(inArray(products.id, [...ids]));
  return rows.map(toProduct);
}

export async function getRelatedProducts(
  db: Executor,
  product: Product,
  limit = 4,
): Promise<Product[]> {
  if (!product.categoryId) return [];
  const rows = await baseProductQuery(db)
    .where(
      and(
        eq(products.active, true),
        eq(products.categoryId, product.categoryId),
        sql`${products.id} <> ${product.id}`,
      ),
    )
    .orderBy(desc(products.featured), asc(products.name))
    .limit(limit);
  return rows.map(toProduct);
}

export interface ProductInput {
  slug: string;
  sku: string;
  name: string;
  description: string;
  priceAmount: number;
  categoryId: string | null;
  imageUrl?: string | null;
  taxCategory?: TaxCategory;
  active?: boolean;
  featured?: boolean;
}

export class DuplicateProductError extends Error {
  constructor(readonly field: "slug" | "sku") {
    super(`A product with this ${field} already exists`);
    this.name = "DuplicateProductError";
  }
}

function rethrowUnique(error: unknown): never {
  const cause = (error as { cause?: { code?: string; constraint?: string } }).cause ?? error;
  const pgError = cause as { code?: string; constraint?: string };
  if (pgError.code === "23505") {
    throw new DuplicateProductError(pgError.constraint?.includes("sku") ? "sku" : "slug");
  }
  throw error;
}

export async function createProduct(
  db: Executor,
  input: ProductInput & { initialStock?: number },
): Promise<Product> {
  const { initialStock = 0, ...values } = input;
  const id = await db
    .transaction(async (tx) => {
      const [row] = await tx.insert(products).values(values).returning({ id: products.id });
      await tx.insert(inventory).values({ productId: row!.id, onHand: initialStock });
      return row!.id;
    })
    .catch(rethrowUnique);
  return (await getProductById(db, id))!;
}

export async function updateProduct(
  db: Executor,
  id: string,
  input: Partial<ProductInput>,
): Promise<Product | null> {
  const updated = await db
    .update(products)
    .set(input)
    .where(eq(products.id, id))
    .returning({ id: products.id })
    .catch(rethrowUnique);
  return updated.length ? getProductById(db, id) : null;
}

export async function deleteProduct(db: Executor, id: string): Promise<boolean> {
  const deleted = await db
    .delete(products)
    .where(eq(products.id, id))
    .returning({ id: products.id });
  return deleted.length > 0;
}

/** Joins cart quantities with live product data into pricing-engine lines. */
export function toCartLine(product: Product, quantity: number): CartLine {
  return {
    productId: product.id,
    sku: product.sku,
    name: product.name,
    categoryIds: product.categoryId ? [product.categoryId] : [],
    unitPrice: product.price,
    quantity,
    taxCategory: product.taxCategory,
  };
}
