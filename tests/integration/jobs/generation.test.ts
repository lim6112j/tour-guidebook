import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { eq, sql } from "drizzle-orm";
import { createTestDb } from "../db/test-db";
import { generationJobs, trips, tripVersions, users } from "@/lib/db/schema";
import { getCurrentTripVersion } from "@/lib/db/queries";
import { claimNextJob, publishVersion, runGeneration } from "@/lib/jobs/worker";
import { MemoryAssetStore } from "@/lib/assets/store";
import type { GenerationDependencies } from "@/lib/jobs/run-generation";
import type { HotspotDraft, ResearchDraft, TripRequest, TripVersionDraft } from "@/lib/trips/types";

const { pool, db } = createTestDb();
const request: TripRequest = {
  destination: "규슈",
  requestText: "온천 여행",
  duration: "3박 4일",
  travelers: 2,
  transport: "public",
  interests: ["온천"],
};

const research: ResearchDraft = {
  destination: "규슈",
  summary: "조용한 온천 여행",
  days: [{ day: 1, title: "도착", summary: "온천", sceneKeys: ["arrival"] }],
  scenes: [
    {
      key: "arrival",
      order: 1,
      title: "유후인 도착",
      description: "온천 마을",
      region: "유후인",
      day: 1,
      motionPreset: "leaves",
      imagePrompt: "수채화 온천 마을",
      hotspots: [
        {
          key: "onsen",
          name: "유후인 온천",
          description: "조용한 노천 온천",
          sources: [{ id: "s1", url: "https://example.com/onsen", title: "관광협회", checkedAt: "2026-12-04T00:00:00.000Z", purpose: "place" }],
        },
      ],
    },
  ],
  sources: [],
};

beforeAll(async () => {
  await migrate(db, { migrationsFolder: "drizzle" });
});

beforeEach(async () => {
  await db.execute(sql`TRUNCATE TABLE users CASCADE`);
  await db.insert(users).values({ id: "user-a", email: "a@example.com", name: "A" });
});

afterAll(async () => {
  await pool.end();
});

async function seedJob(status: "queued" | "running" = "queued", heartbeatAt?: Date) {
  const now = new Date();
  await db.insert(trips).values({
    id: "trip-1",
    userId: "user-a",
    title: "규슈 3박 4일",
    destination: "규슈",
    duration: "3박 4일",
    status: status === "queued" ? "queued" : "researching",
    requestSnapshot: request,
    requestFingerprint: "fingerprint-1",
    createdAt: now,
    updatedAt: now,
  });
  await db.insert(generationJobs).values({
    id: "job-1",
    tripId: "trip-1",
    userId: "user-a",
    kind: "full",
    status,
    stage: status === "queued" ? "queued" : "researching",
    progress: 0,
    requestSnapshot: request,
    estimatedCostUsd: 0.6,
    heartbeatAt,
    createdAt: now,
    updatedAt: now,
  });
}

function fakeDependencies(overrides: Partial<GenerationDependencies> = {}): GenerationDependencies {
  return {
    researchProvider: { research: vi.fn().mockResolvedValue(research) },
    generateImage: vi.fn().mockResolvedValue({
      body: new Uint8Array([1, 2, 3]),
      contentType: "image/png",
      width: 1024,
      height: 576,
      prompt: "test",
    }),
    locate: vi.fn().mockImplementation(async (_image: unknown, hotspots: HotspotDraft[]) =>
      hotspots.map((hotspot, index) => ({ ...hotspot, x: 0.3 + index * 0.2, y: 0.5, radius: 0.08 })),
    ),
    imageSearch: {
      search: vi.fn().mockResolvedValue([
        {
          id: "image-1",
          thumbnailUrl: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl2nKsAAAAASUVORK5CYII=",
          imageUrl: "https://example.com/full.jpg",
          sourcePageUrl: "https://example.com/photo",
          sourceName: "example",
        },
      ]),
    },
    assetStore: new MemoryAssetStore(),
    now: () => new Date("2026-12-04T12:00:00.000Z"),
    ...overrides,
  };
}

describe("generation worker", () => {
  it("publishes a ready version and marks the job succeeded", async () => {
    await seedJob();
    const deps = fakeDependencies();
    await runGeneration("job-1", deps);

    const [job] = await db.select().from(generationJobs).where(eq(generationJobs.id, "job-1"));
    const [trip] = await db.select().from(trips).where(eq(trips.id, "trip-1"));
    expect(job.status).toBe("succeeded");
    expect(job.progress).toBe(100);
    expect(trip.status).toBe("ready");
    expect(trip.currentVersionId).toBeTruthy();
    const saved = await getCurrentTripVersion("user-a", "trip-1");
    expect(saved?.scenes).toHaveLength(1);
    expect(saved?.scenes[0].hotspots[0].images).toHaveLength(1);
    expect(deps.researchProvider.research).toHaveBeenCalledTimes(1);
  });

  it("publishes successful scenes with warnings when one image fails", async () => {
    await seedJob();
    const twoScenes = structuredClone(research);
    twoScenes.scenes.push({ ...twoScenes.scenes[0], key: "dinner", order: 2, title: "저녁" });
    const deps = fakeDependencies({
      researchProvider: { research: vi.fn().mockResolvedValue(twoScenes) },
      generateImage: vi
        .fn()
        .mockResolvedValueOnce({ body: new Uint8Array([1]), contentType: "image/png", width: 1024, height: 576, prompt: "one" })
        .mockRejectedValueOnce(new Error("image failed")),
    });
    await runGeneration("job-1", deps);

    const [trip] = await db.select().from(trips).where(eq(trips.id, "trip-1"));
    const [version] = await db.select().from(tripVersions).where(eq(tripVersions.tripId, "trip-1"));
    expect(trip.status).toBe("ready_with_warnings");
    expect(version.warnings).toHaveLength(1);
    const saved = await getCurrentTripVersion("user-a", "trip-1");
    expect(saved?.scenes).toHaveLength(2);
  });

  it("does not publish a version when every scene image fails", async () => {
    await seedJob();
    await db.update(generationJobs).set({ maxAttempts: 1 }).where(eq(generationJobs.id, "job-1"));
    const deps = fakeDependencies({ generateImage: vi.fn().mockRejectedValue(new Error("image failed")) });
    await expect(runGeneration("job-1", deps)).rejects.toThrow();
    const versions = await db.select().from(tripVersions);
    expect(versions).toHaveLength(0);
    const [job] = await db.select().from(generationJobs).where(eq(generationJobs.id, "job-1"));
    expect(job.status).toBe("failed");
  });

  it("fails terminally at research when no retries remain", async () => {
    await seedJob();
    await db.update(generationJobs).set({ maxAttempts: 1 }).where(eq(generationJobs.id, "job-1"));
    const deps = fakeDependencies({ researchProvider: { research: vi.fn().mockRejectedValue(new Error("research failed")) } });
    await expect(runGeneration("job-1", deps)).rejects.toThrow("research failed");

    const [job] = await db.select().from(generationJobs).where(eq(generationJobs.id, "job-1"));
    const [trip] = await db.select().from(trips).where(eq(trips.id, "trip-1"));
    const versions = await db.select().from(tripVersions);
    expect(job.status).toBe("failed");
    expect(job.failedStage).toBe("researching");
    expect(job.retryCount).toBe(1);
    expect(trip.status).toBe("failed");
    expect(versions).toHaveLength(0);
  });

  it("schedules a bounded retry after a transient research failure", async () => {
    await seedJob();
    const deps = fakeDependencies({ researchProvider: { research: vi.fn().mockRejectedValue(new Error("timeout")) } });
    await expect(runGeneration("job-1", deps)).rejects.toThrow("timeout");
    const [job] = await db.select().from(generationJobs).where(eq(generationJobs.id, "job-1"));
    expect(job.status).toBe("retry_wait");
    expect(job.retryCount).toBe(1);
    expect(job.nextAttemptAt).toBeInstanceOf(Date);
  });

  it("reuses persisted research on retry instead of calling the provider again", async () => {
    await seedJob();
    await db.update(generationJobs).set({ payload: { research } }).where(eq(generationJobs.id, "job-1"));
    const deps = fakeDependencies({ researchProvider: { research: vi.fn().mockRejectedValue(new Error("must not be called")) } });
    await runGeneration("job-1", deps);
    expect(deps.researchProvider.research).not.toHaveBeenCalled();
    const [job] = await db.select().from(generationJobs).where(eq(generationJobs.id, "job-1"));
    expect(job.status).toBe("succeeded");
  });

  it("reclaims a stale running job only once", async () => {
    await seedJob("running", new Date("2026-12-04T11:00:00.000Z"));
    const first = await claimNextJob("worker-1", new Date("2026-12-04T12:00:00.000Z"));
    const second = await claimNextJob("worker-2", new Date("2026-12-04T12:00:00.000Z"));
    expect(first?.id).toBe("job-1");
    expect(second).toBeNull();
  });

  it("publishes a new version while preserving the previous version", async () => {
    await seedJob();
    const draft: TripVersionDraft = {
      tripId: "trip-1",
      summary: "첫 버전",
      days: [],
      scenes: [],
      sources: [],
      generatedAt: "2026-12-04T12:00:00.000Z",
      warnings: [],
    };
    const firstId = await publishVersion(draft);
    const secondId = await publishVersion({ ...draft, summary: "두 번째 버전" });
    const [trip] = await db.select().from(trips).where(eq(trips.id, "trip-1"));
    const versions = await db.select().from(tripVersions).where(eq(tripVersions.tripId, "trip-1"));
    expect(secondId).not.toBe(firstId);
    expect(trip.currentVersionId).toBe(secondId);
    expect(versions).toHaveLength(2);
  });

  it("marks the job succeeded in the same publication transaction", async () => {
    await seedJob();
    await db.update(generationJobs).set({ leaseToken: "lease-1" }).where(eq(generationJobs.id, "job-1"));
    const draft: TripVersionDraft = { tripId: "trip-1", summary: "원자적 발행", days: [], scenes: [], sources: [], generatedAt: "2026-12-04T12:00:00.000Z", warnings: [] };
    await publishVersion(draft, { jobId: "job-1", leaseToken: "lease-1", expectedCurrentVersionId: null });
    const [job] = await db.select().from(generationJobs).where(eq(generationJobs.id, "job-1"));
    expect(job.status).toBe("succeeded");
  });
});
