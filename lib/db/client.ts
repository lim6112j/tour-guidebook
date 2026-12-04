import { Pool } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import * as schema from "./schema";
import { getDatabaseUrl } from "@/lib/config/env";

const globalForDb = globalThis as unknown as { travelPool?: Pool };

export const pool =
  globalForDb.travelPool ??
  new Pool({
    connectionString: getDatabaseUrl(),
    max: 10,
  });

if (process.env.NODE_ENV !== "production") {
  globalForDb.travelPool = pool;
}

export const db = drizzle(pool, { schema });
