import { afterEach, describe, expect, it, vi } from "vitest";
import { logger } from "@/lib/observability/logger";

describe("logger", () => {
  afterEach(() => vi.restoreAllMocks());

  it("redacts credentials but preserves scene identifiers", () => {
    const spy = vi.spyOn(console, "info").mockImplementation(() => undefined);
    logger.info("test", { apiKey: "secret", sceneKey: "arrival", nested: { accessToken: "token" } });
    const output = String(spy.mock.calls[0][0]);
    expect(output).toContain("[redacted]");
    expect(output).toContain("arrival");
    expect(output).not.toContain("secret");
    expect(output).not.toContain("token");
  });
});
