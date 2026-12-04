import { describe, expect, it, vi } from "vitest";
import type { TripRequest } from "@/lib/trips/types";

const transport = vi.fn();
vi.mock("@/lib/openrouter/client", () => ({
  openRouterFetch: (...args: unknown[]) => transport(...args),
}));

import { OpenRouterResearchProvider } from "@/lib/openrouter/research";

const request: TripRequest = {
  destination: "규슈",
  requestText: "조용한 온천과 현지 음식",
  duration: "3박 4일",
  travelers: 2,
  transport: "public",
  interests: ["온천", "음식"],
};

const validPayload = {
  destination: "규슈",
  summary: "유후인과 벳푸를 잇는 조용한 온천 여행",
  days: [{ day: 1, title: "유후인 도착", summary: "온천과 산책", sceneKeys: ["arrival"] }],
  scenes: [
    {
      key: "arrival",
      order: 1,
      title: "유후인에 내리다",
      description: "낙엽이 떨어지는 온천 마을",
      region: "유후인",
      day: 1,
      motionPreset: "leaves",
      imagePrompt: "수채화 온천 마을, 16:9",
      hotspots: [
        {
          key: "onsen",
          name: "유후인 온천",
          description: "조용한 노천 온천",
          sources: [
            {
              id: "source-1",
              url: "https://example.com/onsen",
              title: "유후인 관광협회",
              checkedAt: "2026-12-04T00:00:00.000Z",
              purpose: "place",
            },
          ],
        },
      ],
    },
  ],
  sources: [],
};

function response(payload: unknown) {
  return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(payload) } }] }), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}

describe("OpenRouterResearchProvider", () => {
  it("enables web search and structured output", async () => {
    transport.mockResolvedValue(response(validPayload));
    const provider = new OpenRouterResearchProvider();
    const result = await provider.research(request, new AbortController().signal);

    expect(result.scenes[0].hotspots[0].name).toBe("유후인 온천");
    const [path, init] = transport.mock.calls[0];
    expect(path).toBe("/chat/completions");
    const body = JSON.parse(String(init.body));
    expect(body.plugins).toContainEqual({ id: "web", max_results: 5 });
    expect(body.response_format.type).toBe("json_schema");
    expect(body.response_format.json_schema.strict).toBe(true);
  });

  it("accepts null for optional fields returned by strict structured output", async () => {
    const payload = {
      ...validPayload,
      scenes: validPayload.scenes.map((scene) => ({
        ...scene,
        hotspots: scene.hotspots.map((hotspot) => ({
          ...hotspot,
          nameJa: null,
          address: null,
          sources: hotspot.sources.map((source) => ({ ...source, publishedAt: null })),
        })),
      })),
    };
    transport.mockResolvedValue(response(payload));
    const result = await new OpenRouterResearchProvider().research(request, new AbortController().signal);
    expect(result.scenes[0].hotspots[0].name).toBe("유후인 온천");
  });

  it("rejects malformed JSON", async () => {
    transport.mockResolvedValue(
      new Response(JSON.stringify({ choices: [{ message: { content: "{not-json" } }] }), { status: 200 }),
    );
    await expect(new OpenRouterResearchProvider().research(request, new AbortController().signal)).rejects.toThrow();
  });

  it("rejects research without place sources", async () => {
    const payload = structuredClone(validPayload);
    payload.scenes[0].hotspots[0].sources = [];
    transport.mockResolvedValue(response(payload));
    await expect(new OpenRouterResearchProvider().research(request, new AbortController().signal)).rejects.toThrow();
  });

  it("rejects empty scenes", async () => {
    transport.mockResolvedValue(response({ ...validPayload, scenes: [] }));
    await expect(new OpenRouterResearchProvider().research(request, new AbortController().signal)).rejects.toThrow();
  });

  it("converts an aborted request into ProviderTimeoutError", async () => {
    transport.mockRejectedValue(new DOMException("Aborted", "AbortError"));
    await expect(new OpenRouterResearchProvider().research(request, new AbortController().signal)).rejects.toMatchObject({
      name: "ProviderTimeoutError",
    });
  });

  it("never puts credentials or user email into the prompt", async () => {
    transport.mockResolvedValue(response(validPayload));
    await new OpenRouterResearchProvider().research(request, new AbortController().signal);
    const body = String(transport.mock.calls[0][1].body);
    expect(body).not.toContain("OPENROUTER_API_KEY");
    expect(body).not.toContain("secret-key");
    expect(body).not.toContain("@example.com");
  });
});
