import { afterAll, beforeEach } from "vitest";
import { createDb } from "../../src/client.js";
import { truncateAll } from "../../src/testing.js";

export const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ?? "postgres://turbo:turbo@localhost:5433/turbo_shop_test";

/** One pool per test file, wiped before every test. */
export function useTestDb() {
  const db = createDb(TEST_DATABASE_URL, { max: 5 });
  beforeEach(async () => {
    await truncateAll(db);
  });
  afterAll(async () => {
    await db.$client.end();
  });
  return db;
}
