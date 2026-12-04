import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { eq, sql } from "drizzle-orm";
import { createTestDb } from "../db/test-db";
import { generationJobs, trips, users } from "@/lib/db/schema";

const sessionMock = vi.fn(() => "user-a");
vi.mock("@/lib/auth/session", () => ({ requireUserId: () => sessionMock() }));

import { GET as listTrips, POST as createTrip } from "@/app/api/trips/route";
import { DELETE as deleteTrip, GET as getTrip } from "@/app/api/trips/[tripId]/route";
import { GET as getJob } from "@/app/api/jobs/[jobId]/route";
import { getTripEntryForOwner } from "@/lib/trips/service";
import { createAssetStore } from "@/lib/assets/store";
import { assets, tripVersions } from "@/lib/db/schema";

const { pool, db } = createTestDb();
const validRequest = {
  destination: "규슈",
  requestText: "조용한 온천과 현지 음식",
  duration: "3박 4일",
  travelers: 2,
  budgetKrw: 800_000,
  transport: "public",
  interests: ["온천", "음식"],
};

beforeAll(async () => {
  await migrate(db, { migrationsFolder: "drizzle" });
});

beforeEach(async () => {
  sessionMock.mockReturnValue("user-a");
  await db.execute(sql`TRUNCATE TABLE users CASCADE`);
  await db.insert(users).values([
    { id: "user-a", email: "a@example.com", name: "A" },
    { id: "user-b", email: "b@example.com", name: "B" },
  ]);
});

afterAll(async () => {
  await pool.end();
});

function postRequest(body: unknown) {
  return new NextRequest("http://localhost/api/trips", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("trip API", () => {
  it("creates an owned trip and queued job", async () => {
    const response = await createTrip(postRequest({ request: validRequest }));
    const body = await response.json();

    expect(response.status).toBe(201);
    expect(body.tripId).toBeTruthy();
    expect(body.jobId).toBeTruthy();
    const [trip] = await db.select().from(trips).where(eq(trips.id, body.tripId));
    const [job] = await db.select().from(generationJobs).where(eq(generationJobs.id, body.jobId));
    expect(trip.userId).toBe("user-a");
    expect(trip.status).toBe("queued");
    expect(job.status).toBe("queued");
  });

  it("reuses an identical ready request within 24 hours", async () => {
    const first = await (await createTrip(postRequest({ request: validRequest }))).json();
    await db.update(trips).set({ status: "ready", currentVersionId: "reuse-version" }).where(eq(trips.id, first.tripId));
    await db.update(generationJobs).set({ status: "succeeded" }).where(eq(generationJobs.id, first.jobId));
    await db.insert(tripVersions).values({
      id: "reuse-version",
      tripId: first.tripId,
      versionNumber: 1,
      status: "ready",
      summary: "재사용 테스트",
      days: [],
      sources: [],
      warnings: [],
      generatedAt: new Date(),
      createdAt: new Date(),
    });

    const response = await createTrip(postRequest({ request: validRequest }));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.reusedTripId).toBe(first.tripId);
    const jobs = await db.select().from(generationJobs);
    expect(jobs).toHaveLength(1);
  });

  it("uses version completion time for the 24-hour reuse window", async () => {
    const first = await (await createTrip(postRequest({ request: validRequest }))).json();
    const oldDate = new Date(Date.now() - 30 * 60 * 60 * 1000);
    await db.update(trips).set({ status: "ready", currentVersionId: "recent-version", createdAt: oldDate }).where(eq(trips.id, first.tripId));
    await db.update(generationJobs).set({ status: "succeeded" }).where(eq(generationJobs.id, first.jobId));
    await db.insert(tripVersions).values({
      id: "recent-version",
      tripId: first.tripId,
      versionNumber: 1,
      status: "ready",
      summary: "최근 완성",
      days: [],
      sources: [],
      warnings: [],
      generatedAt: new Date(),
      createdAt: new Date(),
    });
    const response = await createTrip(postRequest({ request: validRequest }));
    const body = await response.json();
    expect(response.status).toBe(200);
    expect(body.reusedTripId).toBe(first.tripId);
  });

  it("bypasses reuse when regenerate is true", async () => {
    const first = await (await createTrip(postRequest({ request: validRequest }))).json();
    await db.update(trips).set({ status: "ready" }).where(eq(trips.id, first.tripId));
    await db.update(generationJobs).set({ status: "succeeded" }).where(eq(generationJobs.id, first.jobId));

    const response = await createTrip(postRequest({ request: validRequest, regenerate: true }));
    expect(response.status).toBe(201);
    const jobs = await db.select().from(generationJobs);
    expect(jobs).toHaveLength(2);
  });

  it("blocks a second concurrent job", async () => {
    await createTrip(postRequest({ request: validRequest }));
    const response = await createTrip(postRequest({ request: { ...validRequest, destination: "후쿠오카" } }));
    expect(response.status).toBe(409);
  });

  it("blocks the fourth daily generation", async () => {
    for (let index = 0; index < 3; index += 1) {
      const response = await createTrip(postRequest({ request: { ...validRequest, destination: `목적지-${index}` } }));
      expect(response.status).toBe(201);
      const body = await response.json();
      await db.update(generationJobs).set({ status: "succeeded" }).where(eq(generationJobs.id, body.jobId));
      await db.update(trips).set({ status: "failed" }).where(eq(trips.id, body.tripId));
    }
    const response = await createTrip(postRequest({ request: { ...validRequest, destination: "네 번째" } }));
    expect(response.status).toBe(429);
  });

  it("hides another user's trip and job and refuses deletion", async () => {
    const created = await (await createTrip(postRequest({ request: validRequest }))).json();
    sessionMock.mockReturnValue("user-b");

    const tripResponse = await getTrip(new NextRequest("http://localhost"), {
      params: Promise.resolve({ tripId: created.tripId }),
    });
    const jobResponse = await getJob(new NextRequest("http://localhost"), {
      params: Promise.resolve({ jobId: created.jobId }),
    });
    const deleteResponse = await deleteTrip(new NextRequest("http://localhost", { method: "DELETE" }), {
      params: Promise.resolve({ tripId: created.tripId }),
    });

    expect(tripResponse.status).toBe(404);
    expect(jobResponse.status).toBe(404);
    expect(deleteResponse.status).toBe(404);
    const remaining = await db.select().from(trips);
    expect(remaining).toHaveLength(1);
  });

  it("lists only the current user's trips", async () => {
    await createTrip(postRequest({ request: validRequest }));
    sessionMock.mockReturnValue("user-b");
    const response = await listTrips(new NextRequest("http://localhost/api/trips"));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual([]);
  });

  it("returns a trip entry with its latest job for the owner", async () => {
    const created = await (await createTrip(postRequest({ request: validRequest }))).json();
    const entry = await getTripEntryForOwner("user-a", created.tripId);
    expect(entry?.trip.id).toBe(created.tripId);
    expect(entry?.job?.id).toBe(created.jobId);
    expect(entry?.details).toBeNull();
  });

  it("deletes stored assets when a trip is deleted", async () => {
    const created = await (await createTrip(postRequest({ request: validRequest }))).json();
    await db.update(generationJobs).set({ status: "succeeded" }).where(eq(generationJobs.id, created.jobId));
    const key = `trips/${created.tripId}/scene.svg`;
    await createAssetStore().put(key, new Uint8Array([1, 2, 3]), "image/svg+xml");
    await db.insert(assets).values({ key, userId: "user-a", tripId: created.tripId, contentType: "image/svg+xml", size: 3, sha256: "abc", provider: "test" });
    const response = await deleteTrip(new NextRequest("http://localhost", { method: "DELETE" }), { params: Promise.resolve({ tripId: created.tripId }) });
    expect(response.status).toBe(204);
    await expect(createAssetStore().get(key)).rejects.toThrow();
  });

  it("refuses to delete a trip with an active generation job", async () => {
    const created = await (await createTrip(postRequest({ request: validRequest }))).json();
    const response = await deleteTrip(new NextRequest("http://localhost", { method: "DELETE" }), { params: Promise.resolve({ tripId: created.tripId }) });
    expect(response.status).toBe(409);
    expect(await db.select().from(trips)).toHaveLength(1);
  });
});
