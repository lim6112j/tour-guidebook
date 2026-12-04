import { afterEach, describe, expect, it, vi } from "vitest";
import { getDatabaseUrl, isProductionRuntime } from "@/lib/config/env";

describe("runtime environment", () => {
  const originalPhase = process.env.NEXT_PHASE;
  const originalDatabaseUrl = process.env.DATABASE_URL;

  afterEach(() => {
    vi.unstubAllEnvs();
    if (originalPhase === undefined) delete process.env.NEXT_PHASE;
    else process.env.NEXT_PHASE = originalPhase;
    if (originalDatabaseUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = originalDatabaseUrl;
  });

  it("allows local test defaults outside production", () => {
    vi.stubEnv("NODE_ENV", "test");
    delete process.env.DATABASE_URL;
    expect(isProductionRuntime()).toBe(false);
    expect(getDatabaseUrl()).toContain("travel_test");
  });

  it("requires a database URL in a production runtime", () => {
    vi.stubEnv("NODE_ENV", "production");
    delete process.env.NEXT_PHASE;
    delete process.env.DATABASE_URL;
    expect(isProductionRuntime()).toBe(true);
    expect(() => getDatabaseUrl()).toThrow("DATABASE_URL");
  });

  it("allows production builds without runtime secrets", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_PHASE", "phase-production-build");
    delete process.env.DATABASE_URL;
    expect(isProductionRuntime()).toBe(false);
  });
});
