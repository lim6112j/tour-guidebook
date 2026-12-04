import { afterAll, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { createTestDb } from "./test-db";

const { pool, db } = createTestDb();

afterAll(async () => {
  await pool.end();
});

it("applies the Drizzle migration to a clean test database", async () => {
  await migrate(db, { migrationsFolder: "drizzle" });
  const result = await db.execute(sql`select to_regclass('public.trips') as table_name`);
  expect(result.rows[0]?.table_name).toBe("trips");
});
