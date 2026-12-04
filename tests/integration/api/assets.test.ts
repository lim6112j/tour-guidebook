import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { sql } from "drizzle-orm";
import { createTestDb } from "../db/test-db";
import { assets, trips, users } from "@/lib/db/schema";
import { createAssetStore } from "@/lib/assets/store";

const sessionMock = vi.fn(() => "user-a");
vi.mock("@/lib/auth/session", () => ({ requireUserId: () => sessionMock() }));

import { GET } from "@/app/api/assets/[...key]/route";

const { pool, db } = createTestDb();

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
  await db.insert(trips).values({
    id: "trip-1",
    userId: "user-a",
    title: "규슈",
    destination: "규슈",
    duration: "3박 4일",
    status: "ready",
    requestSnapshot: { destination: "규슈", requestText: "", duration: "3박 4일", travelers: 2, transport: "public", interests: ["온천"] },
    requestFingerprint: "asset-fingerprint",
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  await db.insert(assets).values({
    key: "trips/trip-1/scene.svg",
    userId: "user-a",
    tripId: "trip-1",
    contentType: "image/svg+xml",
    size: 3,
    sha256: "abc",
    provider: "test",
  });
  await createAssetStore().put("trips/trip-1/scene.svg", new Uint8Array([1, 2, 3]), "image/svg+xml");
});

afterAll(async () => {
  await pool.end();
});

describe("asset API", () => {
  it("serves a stored asset to its owner", async () => {
    const response = await GET(new NextRequest("http://localhost"), { params: Promise.resolve({ key: ["trips", "trip-1", "scene.svg"] }) });
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("image/svg+xml");
    expect(Array.from(new Uint8Array(await response.arrayBuffer()))).toEqual([1, 2, 3]);
  });

  it("hides another user's asset with 404", async () => {
    sessionMock.mockReturnValue("user-b");
    const response = await GET(new NextRequest("http://localhost"), { params: Promise.resolve({ key: ["trips", "trip-1", "scene.svg"] }) });
    expect(response.status).toBe(404);
  });
});
