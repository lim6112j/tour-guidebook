import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { eq, sql } from "drizzle-orm";
import { createTestDb } from "./test-db";
import { scenes, trips, tripVersions, users } from "@/lib/db/schema";
import { getCurrentTripVersion } from "@/lib/db/queries";
import { restoreTripVersion } from "@/lib/trips/service";

const { pool, db } = createTestDb();

beforeAll(async () => {
  await migrate(db, { migrationsFolder: "drizzle" });
});

beforeEach(async () => {
  await db.execute(sql`TRUNCATE TABLE users CASCADE`);
  const now = new Date();
  await db.insert(users).values({ id: "user-a", email: "a@example.com", name: "A" });
  await db.insert(trips).values({
    id: "trip-1",
    userId: "user-a",
    title: "규슈",
    destination: "규슈",
    duration: "3박 4일",
    status: "ready",
    requestSnapshot: { destination: "규슈", requestText: "", duration: "3박 4일", travelers: 2, transport: "public", interests: ["온천"] },
    requestFingerprint: "version-fingerprint",
    currentVersionId: "version-2",
    createdAt: now,
    updatedAt: now,
  });
  await db.insert(tripVersions).values([
    { id: "version-1", tripId: "trip-1", versionNumber: 1, status: "ready", summary: "첫 버전", days: [], sources: [], warnings: [], generatedAt: now, createdAt: now },
    { id: "version-2", tripId: "trip-1", versionNumber: 2, status: "ready_with_warnings", summary: "두 번째 버전", days: [], sources: [], warnings: ["scene:old"], generatedAt: now, createdAt: now },
  ]);
  await db.insert(scenes).values([
    { id: "scene-1", versionId: "version-1", order: 1, title: "첫 장면", description: "첫 버전 장면", region: "유후인", motionPreset: "leaves", backgroundAssetKey: "assets/v1.svg" },
    { id: "scene-2", versionId: "version-2", order: 1, title: "둘째 장면", description: "두 번째 버전 장면", region: "벳푸", motionPreset: "steam", backgroundAssetKey: "assets/v2.svg" },
  ]);
});

afterAll(async () => {
  await pool.end();
});

describe("trip version history", () => {
  it("reads an older version without changing the current pointer", async () => {
    const older = await getCurrentTripVersion("user-a", "trip-1", "version-1");
    expect(older?.summary).toBe("첫 버전");
    expect(older?.scenes[0].title).toBe("첫 장면");
    expect(older?.versions.find((version) => version.id === "version-2")?.isCurrent).toBe(true);
    const [trip] = await db.select().from(trips).where(eq(trips.id, "trip-1"));
    expect(trip.currentVersionId).toBe("version-2");
  });

  it("restores an owned ready version as the current pointer", async () => {
    await restoreTripVersion("user-a", "trip-1", "version-1");
    const [trip] = await db.select().from(trips).where(eq(trips.id, "trip-1"));
    expect(trip.currentVersionId).toBe("version-1");
    expect(trip.status).toBe("ready");
  });

  it("rejects restoring another user's version", async () => {
    await expect(restoreTripVersion("user-b", "trip-1", "version-1")).rejects.toMatchObject({ name: "NotFoundError" });
  });
});
