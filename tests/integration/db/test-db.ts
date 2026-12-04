import { Pool } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import * as schema from "@/lib/db/schema";

export const testDatabaseUrl =
  process.env.TEST_DATABASE_URL ?? "postgres://travel_test:travel_test@127.0.0.1:55432/travel_test";

export function createTestDb() {
  const pool = new Pool({ connectionString: testDatabaseUrl, max: 5 });
  return { pool, db: drizzle(pool, { schema }) };
}
