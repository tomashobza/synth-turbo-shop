import { describe, expect, it } from "vitest";
import {
  DuplicateProductError,
  deleteProduct,
  getFeaturedProducts,
  getProductBySlug,
  getRelatedProducts,
  listCategories,
  searchProducts,
  updateProduct,
} from "../../src/repositories/catalog.js";
import { makeCategory, makeProduct } from "./factories.js";
import { useTestDb } from "./helpers.js";

const db = useTestDb();

describe("catalog repository", () => {
  it("creates products with inventory and reads them back by slug", async () => {
    const category = await makeCategory(db, "Kitchen");
    const created = await makeProduct(db, {
      slug: "cast-iron-skillet",
      name: "Cast Iron Skillet",
      categoryId: category.id,
      priceAmount: 5400,
      initialStock: 3,
    });
    const found = await getProductBySlug(db, "cast-iron-skillet");
    expect(found).toMatchObject({
      id: created.id,
      name: "Cast Iron Skillet",
      price: { amount: 5400, currency: "USD" },
      categorySlug: "kitchen",
      stock: { onHand: 3, reserved: 0, available: 3, status: "low_stock" },
    });
  });

  it("hides inactive products from the storefront unless asked", async () => {
    await makeProduct(db, { slug: "hidden", active: false });
    expect(await getProductBySlug(db, "hidden")).toBeNull();
    expect(await getProductBySlug(db, "hidden", { includeInactive: true })).not.toBeNull();
    expect((await searchProducts(db)).total).toBe(0);
    expect((await searchProducts(db, { includeInactive: true })).total).toBe(1);
  });

  it("rejects duplicate slugs and skus with a typed error", async () => {
    await makeProduct(db, { slug: "dup", sku: "DUP-1" });
    await expect(makeProduct(db, { slug: "dup" })).rejects.toMatchObject({ field: "slug" });
    await expect(makeProduct(db, { sku: "DUP-1" })).rejects.toBeInstanceOf(DuplicateProductError);
    await expect(makeProduct(db, { sku: "DUP-1" })).rejects.toMatchObject({ field: "sku" });
  });

  it("searches by full-text prefix, sku and category", async () => {
    const apparel = await makeCategory(db, "Apparel");
    const kitchen = await makeCategory(db, "Kitchenware");
    await makeProduct(db, {
      name: "Linen Shirt",
      description: "Breathable",
      categoryId: apparel.id,
      sku: "APP-1",
    });
    await makeProduct(db, {
      name: "Wool Sweater",
      description: "Warm linen blend",
      categoryId: apparel.id,
    });
    await makeProduct(db, {
      name: "Linen Tea Towel",
      description: "Absorbent",
      categoryId: kitchen.id,
    });
    await makeProduct(db, { name: "Skillet", description: "Heavy", categoryId: kitchen.id });

    const linen = await searchProducts(db, { q: "lin" });
    expect(linen.items.map((p) => p.name).sort()).toEqual([
      "Linen Shirt",
      "Linen Tea Towel",
      "Wool Sweater",
    ]);

    const apparelLinen = await searchProducts(db, {
      q: "linen",
      categorySlug: "apparel",
      sort: "name",
    });
    expect(apparelLinen.items.map((p) => p.name)).toEqual(["Linen Shirt", "Wool Sweater"]);

    expect((await searchProducts(db, { q: "app-1" })).items.map((p) => p.name)).toEqual([
      "Linen Shirt",
    ]);
    expect((await searchProducts(db, { q: "%" })).total).toBe(0);
    expect((await searchProducts(db, { q: "&&" })).total).toBe(0);
  });

  it("ranks name matches first for relevance sort", async () => {
    await makeProduct(db, { name: "Plain Mug", description: "Holds tea, not a teapot" });
    await makeProduct(db, { name: "Teapot", description: "Teapot for loose tea" });
    const result = await searchProducts(db, { q: "teapot" });
    expect(result.items[0]?.name).toBe("Teapot");
  });

  it("sorts and paginates", async () => {
    for (const price of [500, 1500, 1000, 2500, 2000])
      await makeProduct(db, { priceAmount: price });
    const page1 = await searchProducts(db, { sort: "price_asc", pageSize: 2 });
    const page3 = await searchProducts(db, { sort: "price_asc", pageSize: 2, page: 3 });
    expect(page1.items.map((p) => p.price.amount)).toEqual([500, 1000]);
    expect(page3.items.map((p) => p.price.amount)).toEqual([2500]);
    expect(page1).toMatchObject({ total: 5, pageCount: 3, page: 1 });
    const desc = await searchProducts(db, { sort: "price_desc", pageSize: 1 });
    expect(desc.items[0]?.price.amount).toBe(2500);
  });

  it("filters to in-stock products", async () => {
    await makeProduct(db, { name: "Gone", initialStock: 0 });
    await makeProduct(db, { name: "Here", initialStock: 2 });
    const result = await searchProducts(db, { inStockOnly: true });
    expect(result.items.map((p) => p.name)).toEqual(["Here"]);
  });

  it("lists categories in sort order and finds featured and related products", async () => {
    const b = await makeCategory(db, "Beta");
    await makeCategory(db, "Alpha");
    const one = await makeProduct(db, { name: "One", categoryId: b.id, featured: true });
    await makeProduct(db, { name: "Two", categoryId: b.id });
    await makeProduct(db, { name: "Three", categoryId: b.id, active: false });
    expect((await listCategories(db)).map((c) => c.name)).toEqual(["Alpha", "Beta"]);
    expect((await getFeaturedProducts(db)).map((p) => p.name)).toEqual(["One"]);
    expect((await getRelatedProducts(db, one)).map((p) => p.name)).toEqual(["Two"]);
  });

  it("updates and deletes products", async () => {
    const p = await makeProduct(db, { name: "Before" });
    const updated = await updateProduct(db, p.id, { name: "After", priceAmount: 4321 });
    expect(updated).toMatchObject({ name: "After", price: { amount: 4321 } });
    expect(updated!.updatedAt.getTime()).toBeGreaterThanOrEqual(p.updatedAt.getTime());
    expect(await deleteProduct(db, p.id)).toBe(true);
    expect(await deleteProduct(db, p.id)).toBe(false);
    expect(await updateProduct(db, p.id, { name: "Ghost" })).toBeNull();
  });
});
