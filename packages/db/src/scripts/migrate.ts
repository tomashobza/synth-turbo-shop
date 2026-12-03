import { DEFAULT_DATABASE_URL } from "../client.js";
import { migrateUrl } from "../migrate.js";

const url = process.env.DATABASE_URL ?? DEFAULT_DATABASE_URL;
await migrateUrl(url);
console.info(`Migrated ${new URL(url).pathname.slice(1)}`);
