import { describe, expect, it } from "vitest";
import { MemoryAssetStore } from "@/lib/assets/store";

describe("MemoryAssetStore", () => {
  it("stores, reads, and deletes bytes by key", async () => {
    const store = new MemoryAssetStore();
    await store.put("assets/a.png", new Uint8Array([1, 2, 3]), "image/png");
    expect(Array.from(await store.get("assets/a.png"))).toEqual([1, 2, 3]);
    await store.delete("assets/a.png");
    await expect(store.get("assets/a.png")).rejects.toThrow();
  });
});
