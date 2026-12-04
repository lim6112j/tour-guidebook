import { beforeEach, describe, expect, it, vi } from "vitest";
import type { HotspotDraft, SceneDraft, TripRequest } from "@/lib/trips/types";

const transport = vi.fn();
vi.mock("@/lib/openrouter/client", () => ({
  openRouterFetch: (...args: unknown[]) => transport(...args),
}));

import { generateSceneImage, locateHotspots } from "@/lib/openrouter/images";

const request: TripRequest = {
  destination: "규슈",
  requestText: "온천 여행",
  duration: "3박 4일",
  travelers: 2,
  transport: "public",
  interests: ["온천"],
};

const scene: SceneDraft = {
  key: "arrival",
  order: 1,
  title: "유후인 도착",
  description: "온천 마을",
  region: "유후인",
  motionPreset: "leaves",
  imagePrompt: "수채화 온천 마을",
  hotspots: [],
};

const hotspot: HotspotDraft = {
  key: "onsen",
  name: "유후인 온천",
  description: "노천 온천",
  sources: [{ id: "s1", url: "https://example.com", title: "관광협회", checkedAt: "2026-12-04T00:00:00.000Z", purpose: "place" }],
};

function imageResponse() {
  return new Response(
    JSON.stringify({ data: [{ b64_json: Buffer.from("fake-image").toString("base64"), media_type: "image/png" }] }),
    { status: 200 },
  );
}

function locationResponse(payload: unknown) {
  return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(payload) } }] }), { status: 200 });
}

describe("scene image providers", () => {
  beforeEach(() => {
    transport.mockReset();
  });

  it("requests a 16:9 watercolor background without studio characters or logos", async () => {
    transport.mockResolvedValue(imageResponse());
    const image = await generateSceneImage(scene, request, new AbortController().signal);

    expect(image.width).toBe(1024);
    expect(image.height).toBe(576);
    expect(Buffer.from(image.body).toString()).toBe("fake-image");
    const [path, init] = transport.mock.calls[0];
    expect(path).toBe("/images");
    const body = JSON.parse(String(init.body));
    expect(body.model).toBe("google/gemini-2.5-flash-image");
    expect(body.aspect_ratio).toBe("16:9");
    expect(body.response_format).toBe("b64_json");
    expect(body.prompt).toContain("watercolor");
    expect(body.prompt).not.toMatch(/character|logo/i);
  });

  it("converts image provider failures into SceneGenerationError", async () => {
    transport.mockResolvedValue(new Response("failed", { status: 500 }));
    await expect(generateSceneImage(scene, request, new AbortController().signal)).rejects.toMatchObject({
      name: "SceneGenerationError",
    });
  });

  it("localizes hotspots and enlarges tap targets", async () => {
    transport.mockResolvedValue(locationResponse([{ key: "onsen", x: 0.5, y: 0.5, radius: 0.005 }]));
    const image = { body: new Uint8Array([1, 2, 3]), contentType: "image/png", width: 1024, height: 576, prompt: "test" };
    const result = await locateHotspots(image, [hotspot], new AbortController().signal);

    expect(result[0].x).toBe(0.5);
    expect(result[0].radius).toBeGreaterThanOrEqual(44 / (2 * 1024));
    const body = JSON.parse(String(transport.mock.calls[0][1].body));
    expect(body.messages[0].content[1].image_url.url).toContain("data:image/png;base64,");
  });

  it("accepts the vision model's places object response", async () => {
    transport.mockResolvedValue(locationResponse({ places: [{ key: "onsen", x: 0.5, y: 0.5, radius: 0.08 }] }));
    const image = { body: new Uint8Array([1, 2, 3]), contentType: "image/png", width: 1024, height: 576, prompt: "test" };
    const result = await locateHotspots(image, [hotspot], new AbortController().signal);
    expect(result[0].name).toBe("유후인 온천");
  });

  it("retries once when hotspot coordinates are invalid", async () => {
    transport
      .mockResolvedValueOnce(locationResponse({ places: [{ key: "onsen", x: 1.2, y: 0.5, radius: 0.08 }] }))
      .mockResolvedValueOnce(locationResponse({ places: [{ key: "onsen", x: 0.5, y: 0.5, radius: 0.08 }] }));
    const image = { body: new Uint8Array([1, 2, 3]), contentType: "image/png", width: 1024, height: 576, prompt: "test" };
    const result = await locateHotspots(image, [hotspot], new AbortController().signal);
    expect(result[0].x).toBe(0.5);
    expect(transport).toHaveBeenCalledTimes(2);
  });

  it("rejects out-of-bounds hotspot coordinates", async () => {
    transport.mockResolvedValue(locationResponse([{ key: "onsen", x: 1.2, y: 0.5, radius: 0.08 }]));
    const image = { body: new Uint8Array([1]), contentType: "image/png", width: 1024, height: 576, prompt: "test" };
    await expect(locateHotspots(image, [hotspot], new AbortController().signal)).rejects.toThrow();
  });

  it("rejects tap targets that extend outside the image", async () => {
    transport.mockResolvedValue(locationResponse([{ key: "onsen", x: 0.01, y: 0.5, radius: 0.08 }]));
    const image = { body: new Uint8Array([1]), contentType: "image/png", width: 1024, height: 576, prompt: "test" };
    await expect(locateHotspots(image, [hotspot], new AbortController().signal)).rejects.toThrow();
  });

  it("rejects duplicate location keys", async () => {
    transport.mockResolvedValue(
      locationResponse([
        { key: "onsen", x: 0.3, y: 0.5, radius: 0.08 },
        { key: "onsen", x: 0.7, y: 0.5, radius: 0.08 },
      ]),
    );
    const image = { body: new Uint8Array([1]), contentType: "image/png", width: 1024, height: 576, prompt: "test" };
    const second = { ...hotspot, key: "food", name: "현지 음식" };
    await expect(locateHotspots(image, [hotspot, second], new AbortController().signal)).rejects.toThrow();
  });

  it("rejects overlapping hotspots", async () => {
    transport.mockResolvedValue(
      locationResponse([
        { key: "onsen", x: 0.5, y: 0.5, radius: 0.08 },
        { key: "food", x: 0.52, y: 0.5, radius: 0.08 },
      ]),
    );
    const image = { body: new Uint8Array([1]), contentType: "image/png", width: 1024, height: 576, prompt: "test" };
    const second = { ...hotspot, key: "food", name: "현지 음식" };
    await expect(locateHotspots(image, [hotspot, second], new AbortController().signal)).rejects.toThrow();
  });
});
