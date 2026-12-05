import { getDb, schema, type DB } from "@life/db";
import { env } from "../env";

export const db: DB = getDb(env.DATABASE_URL);
export { schema };
export type { DB };
/** A transaction handle has the same query API as db. */
export type Tx = Parameters<Parameters<DB["transaction"]>[0]>[0];
export type Executor = DB | Tx;
