import { migrateUrl } from "../../src/migrate.js";
import { TEST_DATABASE_URL } from "./helpers.js";

export default async function setup() {
  await migrateUrl(TEST_DATABASE_URL);
}
