import { expect, test } from "@playwright/test";
import { Pool } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { sql } from "drizzle-orm";
import { encode } from "next-auth/jwt";
import * as schema from "../../lib/db/schema";

const databaseUrl = process.env.TEST_DATABASE_URL ?? "postgres://travel_test:travel_test@127.0.0.1:55432/travel_test";
const pool = new Pool({ connectionString: databaseUrl, max: 5 });
const db = drizzle(pool, { schema });
const secret = "travel-scroll-e2e-secret";

test.beforeAll(async () => {
  await migrate(db, { migrationsFolder: "drizzle" });
  await db.execute(sql`TRUNCATE TABLE users CASCADE`);
  const now = new Date();
  await db.insert(schema.users).values([
    { id: "user-a", email: "a@example.com", name: "A", createdAt: now },
    { id: "user-b", email: "b@example.com", name: "B", createdAt: now },
  ]);
  await db.insert(schema.trips).values({
    id: "trip-1",
    userId: "user-a",
    title: "규슈 온천 화첩",
    destination: "규슈",
    duration: "3박 4일",
    status: "ready",
    requestSnapshot: { destination: "규슈", requestText: "", duration: "3박 4일", travelers: 2, transport: "public", interests: ["온천"] },
    requestFingerprint: "e2e-fingerprint",
    currentVersionId: "version-1",
    createdAt: now,
    updatedAt: now,
  });
  await db.insert(schema.tripVersions).values({
    id: "version-1",
    tripId: "trip-1",
    versionNumber: 1,
    status: "ready",
    summary: "조용한 온천 여행",
    days: [],
    sources: [],
    warnings: [],
    generatedAt: now,
    createdAt: now,
  });
  await db.insert(schema.scenes).values([
    { id: "scene-1", versionId: "version-1", order: 1, title: "유후인에 내리다", description: "낙엽이 떨어지는 온천 마을", region: "유후인", motionPreset: "leaves", backgroundAssetKey: "assets/scene-1.svg" },
    { id: "scene-2", versionId: "version-1", order: 2, title: "벳푸의 저녁", description: "김이 피어오르는 온천 거리", region: "벳푸", motionPreset: "steam", backgroundAssetKey: "assets/scene-2.svg" },
    { id: "scene-3", versionId: "version-1", order: 3, title: "구로카와의 아침", description: "물결이 반짝이는 계곡", region: "구로카와", motionPreset: "water", backgroundAssetKey: "assets/scene-3.svg" },
  ]);
  await db.insert(schema.hotspots).values({
    id: "hotspot-1",
    sceneId: "scene-1",
    key: "onsen",
    name: "유후인 온천",
    description: "조용한 노천 온천",
    x: 0.4,
    y: 0.6,
    radius: 0.08,
    sources: [],
  });
  await db.insert(schema.placeImages).values({
    id: "image-1",
    hotspotId: "hotspot-1",
    thumbnailUrl: "/api/assets/thumb-1.svg",
    imageUrl: "https://example.com/full.jpg",
    sourcePageUrl: "https://example.com/photo",
    sourceName: "example",
  });
});

test.afterAll(async () => {
  await pool.end();
});

async function sessionCookie(userId: string, email: string) {
  const token = await encode({ secret, token: { uid: userId, sub: userId, email, name: userId }, maxAge: 3600 });
  return { name: "next-auth.session-token", value: token, url: "http://127.0.0.1:3100" };
}

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="576"><rect width="1024" height="576" fill="#d8dfc9"/><circle cx="780" cy="140" r="70" fill="#f7f1e3"/><path d="M0 430 Q220 300 430 410 T860 380 T1024 420 V576 H0Z" fill="#6f8a72"/></svg>`;

test("saved scroll navigates, opens hotspots, and reopens without generation calls", async ({ page }) => {
  let generationCalls = 0;
  page.on("request", (request) => {
    if (request.method() === "POST" && request.url().includes("/api/trips")) generationCalls += 1;
  });
  await page.route("**/api/assets/**", (route) => route.fulfill({ status: 200, contentType: "image/svg+xml", body: svg }));
  await page.context().addCookies([await sessionCookie("user-a", "a@example.com")]);

  await page.goto("/trips/trip-1");
  await expect(page.getByRole("heading", { name: "유후인에 내리다" })).toBeVisible();
  await page.screenshot({ path: "test-results/travel-scroll-desktop.png", fullPage: true });
  await page.getByRole("button", { name: "다음 장면" }).click();
  await expect(page.getByRole("heading", { name: "벳푸의 저녁" })).toBeVisible();
  await expect(page).toHaveURL(/scene=2/);

  await page.reload();
  await expect(page.getByRole("heading", { name: "벳푸의 저녁" })).toBeVisible();
  await page.getByRole("button", { name: "이전 장면" }).click();
  await page.getByRole("button", { name: "유후인 온천 핫스팟" }).click();
  await expect(page.getByRole("dialog", { name: "유후인 온천" })).toBeVisible();
  await expect(page.getByRole("img", { name: "유후인 온천 사진 1" })).toBeVisible();
  await page.screenshot({ path: "test-results/travel-scroll-hotspot.png", fullPage: true });
  await page.getByRole("button", { name: "핫스팟 닫기" }).click();
  await page.getByRole("button", { name: "애니메이션 끄기" }).click();
  await expect(page.getByRole("button", { name: "애니메이션 켜기" })).toHaveAttribute("aria-pressed", "false");
  expect(generationCalls).toBe(0);
});

test("mobile layout has no horizontal overflow", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await context.route("**/api/assets/**", (route) => route.fulfill({ status: 200, contentType: "image/svg+xml", body: svg }));
  await context.addCookies([await sessionCookie("user-a", "a@example.com")]);
  const page = await context.newPage();
  await page.goto("/trips/trip-1");
  await expect(page.getByRole("heading", { name: "유후인에 내리다" })).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(overflow).toBe(false);
  await page.screenshot({ path: "test-results/travel-scroll-mobile.png", fullPage: true });
  await context.close();
});

test("guest can create and reopen a trip without Google login", async ({ browser }) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto("/trips/new");
  await expect(page.getByRole("heading", { name: "어디로 떠나볼까요?" })).toBeVisible();
  await page.getByLabel("목적지").fill("규슈");
  await page.getByLabel("기간").fill("3박 4일");
  await page.getByRole("button", { name: "화첩 만들기" }).click();
  await expect(page).toHaveURL(/\/trips\/[0-9a-f-]+/);
  await expect(page.getByRole("heading", { name: "여행 화첩을 그리고 있어요" })).toBeVisible();
  const guestCookie = await context.cookies();
  expect(guestCookie.some((cookie) => cookie.name === "travel_guest_id" && cookie.httpOnly)).toBe(true);
  await page.goto("/trips");
  await expect(page.getByText("규슈 3박 4일")).toBeVisible();
  await context.close();
});

test("another user receives 404 for a saved trip", async ({ browser }) => {
  const context = await browser.newContext();
  await context.route("**/api/assets/**", (route) => route.fulfill({ status: 200, contentType: "image/svg+xml", body: svg }));
  await context.addCookies([await sessionCookie("user-b", "b@example.com")]);
  const page = await context.newPage();
  const response = await page.goto("/trips/trip-1");
  expect(response?.status()).toBe(404);
  await context.close();
});
