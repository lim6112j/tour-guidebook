import { describe, expect, it } from "vitest";
import { canStartGeneration, requestFingerprint } from "@/lib/trips/policy";

describe("generation policy", () => {
  it("blocks concurrent jobs", () => {
    expect(canStartGeneration(1, 0, 0, 1)).toBe(false);
  });

  it("blocks the fourth daily generation", () => {
    expect(canStartGeneration(0, 3, 0, 1)).toBe(false);
  });

  it("blocks estimated spend above the daily cap", () => {
    expect(canStartGeneration(0, 0, 9.5, 0.6)).toBe(false);
  });

  it("allows generation within all limits", () => {
    expect(canStartGeneration(0, 2, 2, 0.6)).toBe(true);
  });

  it("normalizes interest order before fingerprinting", () => {
    const base = {
      destination: "규슈",
      requestText: "",
      duration: "3박 4일",
      travelers: 2,
      transport: "public" as const,
      interests: ["온천", "음식"] as Array<"온천" | "음식">,
    };
    expect(requestFingerprint(base)).toBe(requestFingerprint({ ...base, interests: ["음식", "온천"] }));
  });
});
