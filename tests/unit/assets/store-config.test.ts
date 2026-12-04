import { afterEach, describe, expect, it, vi } from "vitest";
import { createAssetStore, DiskAssetStore, MemoryAssetStore } from "@/lib/assets/store";

describe("asset store configuration", () => {
  const originalPhase = process.env.NEXT_PHASE;
  const originalBucket = process.env.S3_BUCKET;
  const originalMode = process.env.ASSET_STORE;

  afterEach(() => {
    vi.unstubAllEnvs();
    if (originalPhase === undefined) delete process.env.NEXT_PHASE;
    else process.env.NEXT_PHASE = originalPhase;
    if (originalBucket === undefined) delete process.env.S3_BUCKET;
    else process.env.S3_BUCKET = originalBucket;
    if (originalMode === undefined) delete process.env.ASSET_STORE;
    else process.env.ASSET_STORE = originalMode;
  });

  it("uses memory storage in test mode", () => {
    vi.stubEnv("NODE_ENV", "test");
    delete process.env.S3_BUCKET;
    expect(createAssetStore()).toBeInstanceOf(MemoryAssetStore);
  });

  it("uses disk storage when local mode is explicit", () => {
    vi.stubEnv("ASSET_STORE", "local");
    delete process.env.S3_BUCKET;
    expect(createAssetStore()).toBeInstanceOf(DiskAssetStore);
  });

  it("requires explicit memory/local mode or S3 in production", () => {
    vi.stubEnv("NODE_ENV", "production");
    delete process.env.NEXT_PHASE;
    delete process.env.S3_BUCKET;
    delete process.env.ASSET_STORE;
    expect(() => createAssetStore()).toThrow("S3_BUCKET");
  });
});
