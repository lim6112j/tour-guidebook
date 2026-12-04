import { describe, expect, it } from "vitest";
import { openRouterResearchJsonSchema, parseTripRequest } from "@/lib/trips/validation";

const valid = {
  destination: "규슈",
  requestText: "조용한 온천과 현지 음식 위주",
  duration: "3박 4일",
  travelers: 2,
  budgetKrw: 800_000,
  transport: "public",
  interests: ["온천", "음식"],
};

describe("OpenRouter research JSON schema", () => {
  it("removes unsupported formats and makes optional properties nullable and required", () => {
    const schema = openRouterResearchJsonSchema as Record<string, unknown>;
    expect(JSON.stringify(schema)).not.toContain('"format"');

    const visit = (value: unknown) => {
      if (Array.isArray(value)) {
        value.forEach(visit);
        return;
      }
      if (!value || typeof value !== "object") return;
      const node = value as Record<string, unknown>;
      if (node.properties && typeof node.properties === "object") {
        const keys = Object.keys(node.properties as Record<string, unknown>);
        expect(node.required).toEqual(keys);
      }
      Object.values(node).forEach(visit);
    };
    visit(schema);

    const source = (schema.properties as Record<string, unknown>).scenes as Record<string, unknown>;
    const sceneItem = (source.items as Record<string, unknown>);
    const hotspots = (sceneItem.properties as Record<string, unknown>).hotspots as Record<string, unknown>;
    const hotspotItem = hotspots.items as Record<string, unknown>;
    const hotspotProps = hotspotItem.properties as Record<string, unknown>;
    const sources = hotspotProps.sources as Record<string, unknown>;
    const sourceItem = sources.items as Record<string, unknown>;
    const sourceProps = sourceItem.properties as Record<string, unknown>;
    expect(JSON.stringify(sourceProps.publishedAt)).toContain('"null"');
  });
});

describe("parseTripRequest", () => {
  it("accepts and normalizes a valid Kyushu onsen request", () => {
    const parsed = parseTripRequest({ ...valid, destination: "  규슈  ", interests: ["음식", "온천", "온천"] });
    expect(parsed.destination).toBe("규슈");
    expect(parsed.interests).toEqual(["온천", "음식"]);
  });

  it("rejects an empty destination", () => {
    expect(() => parseTripRequest({ ...valid, destination: "   " })).toThrow();
  });

  it("rejects request text over 2000 characters", () => {
    expect(() => parseTripRequest({ ...valid, requestText: "가".repeat(2001) })).toThrow();
  });

  it("rejects travelers outside 1 through 20", () => {
    expect(() => parseTripRequest({ ...valid, travelers: 0 })).toThrow();
    expect(() => parseTripRequest({ ...valid, travelers: 21 })).toThrow();
  });

  it("rejects unknown interests", () => {
    expect(() => parseTripRequest({ ...valid, interests: ["온천", "우주여행"] })).toThrow();
  });
});
