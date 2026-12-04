import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DiskAssetStore } from "@/lib/assets/store";

let root: string;

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "travel-assets-"));
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

describe("DiskAssetStore", () => {
  it("shares stored bytes between instances", async () => {
    const writer = new DiskAssetStore(root);
    const reader = new DiskAssetStore(root);
    await writer.put("trips/trip-1/scene.png", new Uint8Array([1, 2, 3]), "image/png");
    expect(Array.from(await reader.get("trips/trip-1/scene.png"))).toEqual([1, 2, 3]);
    await reader.delete("trips/trip-1/scene.png");
    await expect(writer.get("trips/trip-1/scene.png")).rejects.toThrow();
  });

  it("rejects path traversal and absolute keys", async () => {
    const store = new DiskAssetStore(root);
    await expect(store.put("../escape.png", new Uint8Array([1]), "image/png")).rejects.toThrow();
    await expect(store.get("/etc/passwd")).rejects.toThrow();
  });
});
