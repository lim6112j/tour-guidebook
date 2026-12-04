import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { eq, sql } from "drizzle-orm";
import { createTestDb } from "../db/test-db";
import { generationJobs, scenes, trips, tripVersions, users } from "@/lib/db/schema";
import { runGeneration } from "@/lib/jobs/worker";
import { MemoryAssetStore } from "@/lib/assets/store";
import type { GenerationDependencies } from "@/lib/jobs/run-generation";

const sessionMock = vi.fn(() => "user-a");
vi.mock("@/lib/auth/session", () => ({ requireUserId: () => sessionMock() }));

import { POST as regenerateTrip } from "@/app/api/trips/[tripId]/regenerate/route";
import { POST as regenerateScene } from "@/app/api/scenes/[sceneId]/regenerate/route";

const { pool, db } = createTestDb();
const request = { destination: "규슈", requestText: "", duration: "3박 4일", travelers: 2, transport: "public" as const, interests: ["온천" as const] };

beforeAll(async () => {
  await migrate(db, { migrationsFolder: "drizzle" });
});

beforeEach(async () => {
  sessionMock.mockReturnValue("user-a");
  await db.execute(sql`TRUNCATE TABLE users CASCADE`);
  const now = new Date();
  await db.insert(users).values([
    { id: "user-a", email: "a@example.com", name: "A" },
    { id: "user-b", email: "b@example.com", name: "B" },
  ]);
  await db.insert(trips).values({
    id: "trip-1",
    userId: "user-a",
    title: "규슈 3박 4일",
    destination: "규슈",
    duration: "3박 4일",
    status: "ready",
    requestSnapshot: request,
    requestFingerprint: "regen-fingerprint",
    currentVersionId: "version-1",
    createdAt: now,
    updatedAt: now,
  });
  await db.insert(tripVersions).values({
    id: "version-1",
    tripId: "trip-1",
    versionNumber: 1,
    status: "ready",
    summary: "기존 화첩",
    days: [],
    sources: [],
    warnings: [],
    generatedAt: now,
    createdAt: now,
  });
  await db.insert(scenes).values([
    { id: "scene-1", versionId: "version-1", order: 1, title: "유후인", description: "온천 마을", region: "유후인", motionPreset: "leaves", backgroundAssetKey: "assets/old-1.svg" },
    { id: "scene-2", versionId: "version-1", order: 2, title: "벳푸", description: "온천 거리", region: "벳푸", motionPreset: "steam", backgroundAssetKey: "assets/old-2.svg" },
  ]);
});

afterAll(async () => {
  await pool.end();
});

function post(body: unknown) {
  return new NextRequest("http://localhost", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
}

function failedDependencies(): GenerationDependencies {
  return {
    researchProvider: { research: vi.fn().mockRejectedValue(new Error("research failed")) },
    generateImage: vi.fn(),
    locate: vi.fn(),
    imageSearch: { search: vi.fn() },
    assetStore: new MemoryAssetStore(),
    now: () => new Date("2026-12-04T12:00:00.000Z"),
  };
}

describe("regeneration", () => {
  it("creates a full regeneration job on the same trip and keeps the current version", async () => {
    const response = await regenerateTrip(post({ reason: "stale_info" }), { params: Promise.resolve({ tripId: "trip-1" }) });
    const body = await response.json();
    expect(response.status).toBe(201);
    expect(body.tripId).toBe("trip-1");
    const [trip] = await db.select().from(trips).where(eq(trips.id, "trip-1"));
    const [job] = await db.select().from(generationJobs).where(eq(generationJobs.id, body.jobId));
    expect(trip.currentVersionId).toBe("version-1");
    expect(trip.status).toBe("ready");
    expect(job.kind).toBe("full");
    expect(job.payload).toMatchObject({ reason: "stale_info" });
  });

  it("creates a scene regeneration job with a scene draft", async () => {
    const response = await regenerateScene(post({ reason: "dislike" }), { params: Promise.resolve({ sceneId: "scene-1" }) });
    const body = await response.json();
    expect(response.status).toBe(201);
    expect(body.tripId).toBe("trip-1");
    const [job] = await db.select().from(generationJobs).where(eq(generationJobs.id, body.jobId));
    expect(job.kind).toBe("scene");
    expect(job.sceneId).toBe("scene-1");
    expect(job.payload).toMatchObject({ reason: "dislike", baseVersionId: "version-1", sceneDraft: { title: "유후인" } });
  });

  it("keeps the current version when regeneration fails", async () => {
    const created = await (await regenerateTrip(post({ reason: "more_detail" }), { params: Promise.resolve({ tripId: "trip-1" }) })).json();
    await db.update(generationJobs).set({ maxAttempts: 1 }).where(eq(generationJobs.id, created.jobId));
    await expect(runGeneration(created.jobId, failedDependencies())).rejects.toThrow("research failed");
    const [trip] = await db.select().from(trips).where(eq(trips.id, "trip-1"));
    const [job] = await db.select().from(generationJobs).where(eq(generationJobs.id, created.jobId));
    expect(trip.currentVersionId).toBe("version-1");
    expect(trip.status).toBe("ready");
    expect(job.status).toBe("failed");
  });

  it("hides another user's trip and scene and creates no jobs", async () => {
    sessionMock.mockReturnValue("user-b");
    const tripResponse = await regenerateTrip(post({ reason: "dislike" }), { params: Promise.resolve({ tripId: "trip-1" }) });
    const sceneResponse = await regenerateScene(post({ reason: "dislike" }), { params: Promise.resolve({ sceneId: "scene-1" }) });
    expect(tripResponse.status).toBe(404);
    expect(sceneResponse.status).toBe(404);
    expect(await db.select().from(generationJobs)).toHaveLength(0);
  });

  it("applies daily generation limits to regeneration", async () => {
    const now = new Date();
    for (let index = 0; index < 3; index += 1) {
      await db.insert(generationJobs).values({
        id: `old-job-${index}`,
        tripId: "trip-1",
        userId: "user-a",
        kind: "full",
        status: "succeeded",
        stage: "finalizing",
        progress: 100,
        requestSnapshot: request,
        estimatedCostUsd: 0.6,
        createdAt: now,
        updatedAt: now,
      });
    }
    const response = await regenerateTrip(post({ reason: "dislike" }), { params: Promise.resolve({ tripId: "trip-1" }) });
    expect(response.status).toBe(429);
  });
});
