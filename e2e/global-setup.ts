import { createDb } from "@turbo-shop/db";
import { migrateUrl, seed } from "@turbo-shop/db/tooling";
import { E2E_DATABASE_URL } from "./env.js";

/** Every run starts from the same seeded catalog so specs can rely on product names and stock. */
export default async function globalSetup() {
  await migrateUrl(E2E_DATABASE_URL);
  const db = createDb(E2E_DATABASE_URL, { max: 1 });
  try {
    await seed(db);
  } finally {
    await db.$client.end();
  }
}
