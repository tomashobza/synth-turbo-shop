import { sql } from "drizzle-orm";
import type { Executor } from "./client.js";

const TABLES = [
  "inventory_reservations",
  "order_promotions",
  "order_items",
  "orders",
  "cart_items",
  "carts",
  "sessions",
  "users",
  "promotions",
  "inventory_adjustments",
  "inventory",
  "products",
  "categories",
];

/** Wipes all shop data; used by tests and the seed script, never by the apps. */
export async function truncateAll(db: Executor): Promise<void> {
  await db.execute(sql.raw(`TRUNCATE ${TABLES.join(", ")} RESTART IDENTITY CASCADE`));
}
