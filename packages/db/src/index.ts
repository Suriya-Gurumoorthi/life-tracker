import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

export { schema };
export type DB = PostgresJsDatabase<typeof schema>;

let cached: { db: DB; sql: postgres.Sql } | null = null;

/** One pooled connection per process. */
export function getDb(url = process.env.DATABASE_URL): DB {
  if (cached) return cached.db;
  if (!url) throw new Error("DATABASE_URL is not set");
  const sql = postgres(url, { max: 10, idle_timeout: 30 });
  cached = { db: drizzle(sql, { schema, casing: undefined }), sql };
  return cached.db;
}

export async function closeDb(): Promise<void> {
  if (cached) await cached.sql.end();
  cached = null;
}
