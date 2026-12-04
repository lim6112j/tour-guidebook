import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { eq, sql } from "drizzle-orm";
import { createTestDb } from "../db/test-db";
import { generationJobs, trips, users } from "@/lib/db/schema";
import { runWorkerOnce } from "@/lib/jobs/worker";
import { MemoryAssetStore } from "@/lib/assets/store";
import type { GenerationDependencies } from "@/lib/jobs/run-generation";

const { pool, db } = createTestDb();

beforeAll(async () => migrate(db, { migrationsFolder: "drizzle" }));
beforeEach(async () => {
  await db.execute(sql`TRUNCATE TABLE users CASCADE`);
  const now = new Date();
  await db.insert(users).values({ id: "user-a", email: "a@example.com", name: "A" });
  await db.insert(trips).values({
    id: "trip-1", userId: "user-a", title: "규슈", destination: "규슈", duration: "3박 4일", status: "queued",
    requestSnapshot: { destination: "규슈", requestText: "", duration: "3박 4일", travelers: 2, transport: "public", interests: ["온천"] },
    requestFingerprint: "worker-fingerprint", createdAt: now, updatedAt: now,
  });
  await db.insert(generationJobs).values({
    id: "job-1", tripId: "trip-1", userId: "user-a", kind: "full", status: "queued", stage: "queued", progress: 0,
    requestSnapshot: { destination: "규슈", requestText: "", duration: "3박 4일", travelers: 2, transport: "public", interests: ["온천"] },
    estimatedCostUsd: 0.6, createdAt: now, updatedAt: now,
  });
});
afterAll(async () => pool.end());

describe("worker entrypoint", () => {
  it("claims and completes a queued job", async () => {
    const deps: GenerationDependencies = {
      researchProvider: { research: vi.fn().mockResolvedValue({ destination: "규슈", summary: "여행", days: [], scenes: [], sources: [] }) },
      generateImage: vi.fn(),
      locate: vi.fn(),
      imageSearch: { search: vi.fn() },
      assetStore: new MemoryAssetStore(),
      now: () => new Date("2026-12-04T12:00:00.000Z"),
    };
    await expect(runWorkerOnce(deps)).resolves.toBe("job-1");
    const [job] = await db.select().from(generationJobs).where(eq(generationJobs.id, "job-1"));
    expect(job.status).toBe("succeeded");
  });
});
