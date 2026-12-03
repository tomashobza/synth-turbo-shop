import type { Database } from "../../src/client.js";
import { createCategory, createProduct } from "../../src/repositories/catalog.js";

let counter = 0;

export async function makeCategory(db: Database, name = `Category ${++counter}`) {
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  return createCategory(db, { slug, name });
}

export async function makeProduct(
  db: Database,
  overrides: Partial<Parameters<typeof createProduct>[1]> = {},
) {
  const n = ++counter;
  return createProduct(db, {
    slug: `product-${n}`,
    sku: `SKU-${n}`,
    name: `Product ${n}`,
    description: "A test product",
    priceAmount: 1000,
    categoryId: null,
    initialStock: 10,
    ...overrides,
  });
}

export const validCard = {
  number: "4242424242424242",
  expMonth: 12,
  expYear: 2099,
  cvc: "123",
  holderName: "Test Buyer",
};

export const caAddress = {
  name: "Test Buyer",
  line1: "1 Market St",
  city: "San Francisco",
  region: "CA",
  postalCode: "94105",
  country: "US",
};
