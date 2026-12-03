import { DEFAULT_DATABASE_URL, createDb } from "../client.js";
import { migrateUrl } from "../migrate.js";
import { seed } from "../seed.js";

const url = process.env.DATABASE_URL ?? DEFAULT_DATABASE_URL;
await migrateUrl(url);
const db = createDb(url, { max: 2 });
try {
  const result = await seed(db);
  console.info(`Seeded ${result.categories} categories and ${result.products} products`);
} finally {
  await db.$client.end();
}
