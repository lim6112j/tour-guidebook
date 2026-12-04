import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { sql } from "drizzle-orm";
import { createTestDb } from "./test-db";
import { getCurrentTripVersion } from "@/lib/db/queries";
import { users, trips, tripVersions, scenes, hotspots, placeImages } from "@/lib/db/schema";

const openRouterSpy = vi.fn((..._args: unknown[]) => {
  throw new Error("Saved trip reads must not call OpenRouter");
});
const braveSpy = vi.fn((..._args: unknown[]) => {
  throw new Error("Saved trip reads must not call Brave");
});
vi.mock("@/lib/openrouter/client", () => ({ openRouterFetch: (...args: unknown[]) => openRouterSpy(...args) }));
vi.mock("@/lib/image-search/brave", () => ({ braveFetch: (...args: unknown[]) => braveSpy(...args) }));

const { pool, db } = createTestDb();

beforeAll(async () => {
  await migrate(db, { migrationsFolder: "drizzle" });
  await db.execute(sql`TRUNCATE TABLE users CASCADE`);
});

afterAll(async () => {
  await pool.end();
});

describe("getCurrentTripVersion", () => {
  it("returns ordered scenes, hotspots, images, and sources without provider calls", async () => {
    const now = new Date();
    await db.insert(users).values({ id: "user-a", email: "a@example.com", name: "A", createdAt: now });
    await db.insert(trips).values({
      id: "trip-1",
      userId: "user-a",
      title: "규슈 온천",
      destination: "규슈",
      duration: "3박 4일",
      status: "ready",
      requestSnapshot: {
        destination: "규슈",
        requestText: "",
        duration: "3박 4일",
        travelers: 2,
        transport: "public",
        interests: ["온천"],
      },
      requestFingerprint: "fingerprint-1",
      currentVersionId: "version-1",
      createdAt: now,
      updatedAt: now,
    });
    await db.insert(tripVersions).values({
      id: "version-1",
      tripId: "trip-1",
      versionNumber: 1,
      status: "ready",
      summary: "조용한 온천 여행",
      days: [{ day: 1, title: "도착", summary: "온천", sceneKeys: ["scene-1"] }],
      sources: [{ id: "source-1", url: "https://example.com", title: "관광청", checkedAt: now.toISOString(), purpose: "place" }],
      warnings: [],
      generatedAt: now,
      createdAt: now,
    });
    await db.insert(scenes).values([
      { id: "scene-2", versionId: "version-1", order: 2, title: "저녁", description: "식사", region: "벳푸", motionPreset: "steam", backgroundAssetKey: "assets/2.png" },
      { id: "scene-1", versionId: "version-1", order: 1, title: "도착", description: "온천", region: "유후인", motionPreset: "leaves", backgroundAssetKey: "assets/1.png" },
    ]);
    await db.insert(hotspots).values({
      id: "hotspot-1",
      sceneId: "scene-1",
      key: "onsen-1",
      name: "유후인 온천",
      description: "조용한 온천",
      x: 0.4,
      y: 0.6,
      radius: 0.08,
      sources: [],
    });
    await db.insert(placeImages).values({
      id: "image-1",
      hotspotId: "hotspot-1",
      thumbnailUrl: "https://example.com/thumb.jpg",
      imageUrl: "https://example.com/full.jpg",
      sourcePageUrl: "https://example.com/photo",
      sourceName: "example",
    });

    const result = await getCurrentTripVersion("user-a", "trip-1");

    expect(result?.scenes.map((scene) => scene.id)).toEqual(["scene-1", "scene-2"]);
    expect(result?.scenes[0].hotspots[0].name).toBe("유후인 온천");
    expect(result?.scenes[0].hotspots[0].images[0].sourcePageUrl).toBe("https://example.com/photo");
    expect(result?.sources[0].title).toBe("관광청");
    expect(openRouterSpy).not.toHaveBeenCalled();
    expect(braveSpy).not.toHaveBeenCalled();
  });
});
