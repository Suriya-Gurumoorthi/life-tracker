import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import { fileURLToPath } from "node:url";
import path from "node:path";

const url = process.env.DATABASE_URL ?? "postgres://life:life@localhost:5432/life_tracker";
const sql = postgres(url, { max: 1 });
const folder = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "migrations");

await migrate(drizzle(sql), { migrationsFolder: folder });
console.log("Migrations applied");
await sql.end();
