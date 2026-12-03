import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "./schema.js";

export type Database = NodePgDatabase<typeof schema> & { $client: pg.Pool };
export type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];
/** Repositories accept either the pool-backed db or an open transaction. */
export type Executor = Database | Transaction;

export const DEFAULT_DATABASE_URL = "postgres://turbo:turbo@localhost:5433/turbo_shop";

export function createDb(url: string, options: { max?: number } = {}): Database {
  const pool = new pg.Pool({ connectionString: url, max: options.max ?? 10 });
  return drizzle(pool, { schema });
}

let shared: Database | undefined;

/** Process-wide database handle, configured through DATABASE_URL. */
export function getDb(): Database {
  shared ??= createDb(process.env.DATABASE_URL ?? DEFAULT_DATABASE_URL);
  return shared;
}

export async function closeDb(db: Database): Promise<void> {
  await db.$client.end();
  if (db === shared) shared = undefined;
}
