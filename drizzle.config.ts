import { defineConfig } from "drizzle-kit";

export default defineConfig({
  schema: "./lib/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: {
    url:
      process.env.TEST_DATABASE_URL ??
      process.env.DATABASE_URL ??
      "postgres://travel_test:travel_test@127.0.0.1:55432/travel_test",
  },
});
