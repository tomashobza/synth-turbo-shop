import { slugify } from "@turbo-shop/core";
import type { Database } from "./client.js";
import { createCategory, createProduct } from "./repositories/catalog.js";
import { createPromotion } from "./repositories/promotions.js";
import { createUser } from "./repositories/users.js";
import { truncateAll } from "./testing.js";

export const SEED_USERS = {
  admin: { email: "admin@turbo-shop.test", password: "admin-password", name: "Store Admin" },
  customer: { email: "demo@turbo-shop.test", password: "demo-password", name: "Demo Customer" },
} as const;

type SeedProduct = {
  name: string;
  sku: string;
  price: number;
  stock: number;
  description: string;
  featured?: boolean;
  taxCategory?: "standard" | "reduced" | "exempt";
};

const CATALOG: { name: string; description: string; products: SeedProduct[] }[] = [
  {
    name: "Apparel",
    description: "Everyday clothing made from natural fibres.",
    products: [
      {
        name: "Linen Button-Down Shirt",
        sku: "APP-001",
        price: 6800,
        stock: 40,
        featured: true,
        description:
          "Breathable washed linen shirt with a relaxed fit and mother-of-pearl buttons.",
      },
      {
        name: "Merino Crew Sweater",
        sku: "APP-002",
        price: 11900,
        stock: 25,
        description: "Fine-gauge merino wool sweater that regulates temperature year round.",
      },
      {
        name: "Organic Cotton Tee",
        sku: "APP-003",
        price: 2800,
        stock: 120,
        featured: true,
        description: "Heavyweight organic cotton t-shirt, garment dyed for a soft hand feel.",
      },
      {
        name: "Selvedge Denim Jeans",
        sku: "APP-004",
        price: 14500,
        stock: 18,
        description: "Raw selvedge denim woven on vintage shuttle looms, straight leg.",
      },
      {
        name: "Waxed Canvas Jacket",
        sku: "APP-005",
        price: 22000,
        stock: 8,
        description: "Water-resistant waxed cotton jacket with corduroy collar and brass snaps.",
      },
      {
        name: "Wool Beanie",
        sku: "APP-006",
        price: 3200,
        stock: 60,
        description: "Ribbed lambswool beanie knitted in a small Scottish mill.",
      },
    ],
  },
  {
    name: "Socks",
    description: "Buy two pairs, get the third free.",
    products: [
      {
        name: "Hiking Crew Socks",
        sku: "SOK-001",
        price: 1800,
        stock: 200,
        description: "Cushioned merino blend socks for long days on the trail.",
      },
      {
        name: "Everyday Ankle Socks",
        sku: "SOK-002",
        price: 1200,
        stock: 300,
        description: "Lightweight cotton ankle socks with a reinforced heel.",
      },
      {
        name: "Striped Dress Socks",
        sku: "SOK-003",
        price: 1500,
        stock: 150,
        description: "Mercerised cotton dress socks in a classic stripe.",
      },
      {
        name: "Thermal Boot Socks",
        sku: "SOK-004",
        price: 2200,
        stock: 90,
        description: "Thick wool boot socks for winter commutes.",
      },
    ],
  },
  {
    name: "Kitchen",
    description: "Tools for people who cook every day.",
    products: [
      {
        name: "Cast Iron Skillet",
        sku: "KIT-001",
        price: 5400,
        stock: 30,
        featured: true,
        description: "Pre-seasoned 10-inch cast iron skillet that lasts generations.",
      },
      {
        name: "Chef's Knife",
        sku: "KIT-002",
        price: 12900,
        stock: 15,
        description: "Eight-inch high-carbon stainless chef's knife with a walnut handle.",
      },
      {
        name: "Ceramic Pour-Over Set",
        sku: "KIT-003",
        price: 4600,
        stock: 22,
        description: "Hand-thrown ceramic dripper with matching carafe.",
      },
      {
        name: "Stoneware Mug",
        sku: "KIT-004",
        price: 2400,
        stock: 80,
        description: "Speckled stoneware mug, dishwasher and microwave safe.",
      },
      {
        name: "Linen Tea Towels (Set of 3)",
        sku: "KIT-005",
        price: 3000,
        stock: 45,
        description: "Absorbent stonewashed linen towels that soften with every wash.",
      },
      {
        name: "Olive Wood Cutting Board",
        sku: "KIT-006",
        price: 6200,
        stock: 4,
        description: "End-grain olive wood board, oiled and ready to use.",
      },
    ],
  },
  {
    name: "Books",
    description: "Reading for the kitchen, the trail and the workshop.",
    products: [
      {
        name: "The Bread Handbook",
        sku: "BOK-001",
        price: 3200,
        stock: 35,
        taxCategory: "reduced",
        description: "A practical guide to sourdough, enriched doughs and flatbreads.",
      },
      {
        name: "Field Guide to Mountain Trails",
        sku: "BOK-002",
        price: 2700,
        stock: 28,
        taxCategory: "reduced",
        featured: true,
        description: "Routes, maps and safety advice for fifty classic mountain hikes.",
      },
      {
        name: "Woodworking Basics",
        sku: "BOK-003",
        price: 2900,
        stock: 0,
        taxCategory: "reduced",
        description: "Hand tool techniques for your first furniture projects.",
      },
      {
        name: "Slow Cooking Seasons",
        sku: "BOK-004",
        price: 3500,
        stock: 20,
        taxCategory: "reduced",
        description: "Recipes that reward patience, organised by season.",
      },
    ],
  },
  {
    name: "Outdoor",
    description: "Gear that earns its place in your pack.",
    products: [
      {
        name: "Insulated Water Bottle",
        sku: "OUT-001",
        price: 3800,
        stock: 70,
        featured: true,
        description: "Double-walled steel bottle that keeps drinks cold for 24 hours.",
      },
      {
        name: "Ultralight Day Pack",
        sku: "OUT-002",
        price: 8900,
        stock: 12,
        description: "18-litre ripstop day pack weighing under 400 grams.",
      },
      {
        name: "Camp Enamel Plate Set",
        sku: "OUT-003",
        price: 3400,
        stock: 40,
        description: "Four enamel plates that survive campfires and drops.",
      },
      {
        name: "Headlamp 400",
        sku: "OUT-004",
        price: 4500,
        stock: 3,
        description: "Rechargeable 400-lumen headlamp with red night mode.",
      },
      {
        name: "Merino Trail Gloves",
        sku: "OUT-005",
        price: 3900,
        stock: 33,
        description: "Touchscreen-compatible merino liner gloves.",
      },
    ],
  },
  {
    name: "Home",
    description: "Quiet objects for calm rooms.",
    products: [
      {
        name: "Beeswax Taper Candles",
        sku: "HOM-001",
        price: 2200,
        stock: 55,
        description: "Hand-dipped pure beeswax tapers, set of two.",
      },
      {
        name: "Wool Throw Blanket",
        sku: "HOM-002",
        price: 16500,
        stock: 10,
        featured: true,
        description: "Woven lambswool throw in a herringbone pattern.",
      },
      {
        name: "Ceramic Table Lamp",
        sku: "HOM-003",
        price: 14000,
        stock: 6,
        description: "Glazed stoneware lamp base with linen shade.",
      },
      {
        name: "Linen Cushion Cover",
        sku: "HOM-004",
        price: 3600,
        stock: 48,
        description: "Stonewashed linen cover with hidden zip, 50x50cm.",
      },
      {
        name: "Brass Bottle Opener",
        sku: "HOM-005",
        price: 1900,
        stock: 75,
        description: "Solid brass opener that develops a patina over time.",
      },
    ],
  },
];

export interface SeedOptions {
  /** Set to false to add the demo data on top of existing rows. */
  reset?: boolean;
}

/** Replaces all shop data with a deterministic demo catalog. */
export async function seed(db: Database, options: SeedOptions = {}) {
  if (options.reset ?? true) await truncateAll(db);
  const categoryIds: Record<string, string> = {};
  let productCount = 0;
  for (const [index, group] of CATALOG.entries()) {
    const category = await createCategory(db, {
      slug: slugify(group.name),
      name: group.name,
      description: group.description,
      sortOrder: index,
    });
    categoryIds[category.slug] = category.id;
    for (const p of group.products) {
      await createProduct(db, {
        slug: slugify(p.name),
        sku: p.sku,
        name: p.name,
        description: p.description,
        priceAmount: p.price,
        categoryId: category.id,
        imageUrl: null,
        taxCategory: p.taxCategory ?? "standard",
        featured: p.featured ?? false,
        initialStock: p.stock,
      });
      productCount++;
    }
  }

  await createPromotion(db, {
    name: "Welcome 10% off",
    code: "WELCOME10",
    rule: { type: "percentage", basisPoints: 1000, target: { kind: "all" } },
    priority: 50,
  });
  await createPromotion(db, {
    name: "Free standard shipping",
    code: "SHIPFREE",
    rule: { type: "free_shipping" },
    priority: 90,
  });
  await createPromotion(db, {
    name: "$15 off orders over $100",
    code: "SAVE15",
    rule: { type: "fixed", amount: { amount: 1500, currency: "USD" }, target: { kind: "all" } },
    minSubtotalAmount: 10_000,
    priority: 60,
  });
  await createPromotion(db, {
    name: "Socks: buy 2, get 1 free",
    rule: {
      type: "buy_x_get_y",
      buyQuantity: 2,
      getQuantity: 1,
      discountBasisPoints: 10_000,
      target: { kind: "categories", categoryIds: [categoryIds["socks"]!] },
    },
    priority: 10,
  });
  await createPromotion(db, {
    name: "VIP 25% (cannot be combined)",
    code: "VIP25",
    stacking: "exclusive",
    rule: { type: "percentage", basisPoints: 2500, target: { kind: "all" } },
    priority: 1,
    maxRedemptions: 100,
  });

  await createUser(db, { ...SEED_USERS.admin, role: "admin" });
  await createUser(db, SEED_USERS.customer);
  return { categories: Object.keys(categoryIds).length, products: productCount };
}
