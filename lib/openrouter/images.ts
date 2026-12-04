import { z } from "zod";
import { openRouterFetch } from "./client";
import { SceneGenerationError, ValidationError } from "@/lib/trips/errors";
import type { GeneratedImage, HotspotDraft, PositionedHotspot, SceneDraft, TripRequest } from "@/lib/trips/types";

type Transport = typeof openRouterFetch;

interface ImageResponse {
  data?: Array<{ b64_json?: string; media_type?: string }>;
}

interface ChatResponse {
  choices?: Array<{ message?: { content?: string } }>;
}

const locationSchema = z.array(
  z.object({
    key: z.string(),
    x: z.number(),
    y: z.number(),
    radius: z.number(),
  }),
);

export async function generateSceneImage(
  scene: SceneDraft,
  request: TripRequest,
  signal: AbortSignal,
  transport: Transport = openRouterFetch,
): Promise<GeneratedImage> {
  const prompt = [
    scene.imagePrompt,
    `Destination: ${request.destination}. Region: ${scene.region}.`,
    "Hand-painted watercolor animation-inspired background, warm paper texture, soft natural light, 16:9 composition.",
    "Original cast only, no existing cast or branded marks, no readable text.",
  ].join(" ");

  try {
    const response = await transport("/images", {
      method: "POST",
      signal,
      body: JSON.stringify({
        model: process.env.OPENROUTER_IMAGE_MODEL ?? "google/gemini-2.5-flash-image",
        prompt,
        aspect_ratio: "16:9",
        response_format: "b64_json",
      }),
    });
    if (!response.ok) throw new Error(`Image provider status ${response.status}`);
    const payload = (await response.json()) as ImageResponse;
    const encoded = payload.data?.[0]?.b64_json;
    if (!encoded) throw new Error("Image provider returned no bytes");
    return {
      body: new Uint8Array(Buffer.from(encoded, "base64")),
      contentType: payload.data?.[0]?.media_type ?? "image/png",
      width: 1024,
      height: 576,
      prompt,
    };
  } catch (error) {
    if (error instanceof SceneGenerationError) throw error;
    throw new SceneGenerationError(error instanceof Error ? error.message : undefined);
  }
}

async function requestHotspotLocations(
  image: GeneratedImage,
  hotspots: HotspotDraft[],
  signal: AbortSignal,
  transport: Transport,
): Promise<unknown> {
  const base64 = Buffer.from(image.body).toString("base64");
  const response = await transport("/chat/completions", {
    method: "POST",
    signal,
    body: JSON.stringify({
      model: process.env.OPENROUTER_VISION_MODEL ?? "openai/gpt-4o-mini",
      temperature: 0,
      messages: [
        {
          role: "user",
          content: [
            {
              type: "text",
              text: `Locate each listed place in this generated travel scene. Return JSON only: {"places":[{"key","x","y","radius"}]}. Coordinates are normalized 0..1 from the top-left. Keys: ${hotspots.map((hotspot) => hotspot.key).join(", ")}`,
            },
            { type: "image_url", image_url: { url: `data:${image.contentType};base64,${base64}` } },
          ],
        },
      ],
      response_format: { type: "json_object" },
    }),
  });
  if (!response.ok) throw new ValidationError("핫스팟 위치를 분석하지 못했습니다.");
  const payload = (await response.json()) as ChatResponse;
  const content = payload.choices?.[0]?.message?.content;
  if (!content) throw new ValidationError("핫스팟 위치 결과가 비어 있습니다.");
  return JSON.parse(content) as unknown;
}

function validateHotspotLocations(raw: unknown, hotspots: HotspotDraft[]): PositionedHotspot[] {
  const locations = Array.isArray(raw)
    ? raw
    : raw && typeof raw === "object" && Array.isArray((raw as { places?: unknown }).places)
      ? (raw as { places: unknown[] }).places
      : null;
  const parsed = locationSchema.safeParse(locations);
  if (!parsed.success) throw new ValidationError("핫스팟 좌표 형식이 올바르지 않습니다.");
  const byKey = new Map(hotspots.map((hotspot) => [hotspot.key, hotspot]));
  const minRadius = 44 / (2 * 1024);
  const positioned: PositionedHotspot[] = [];
  const consumedKeys = new Set<string>();

  for (const location of parsed.data) {
    const draft = byKey.get(location.key);
    if (!draft || consumedKeys.has(location.key)) {
      throw new ValidationError("핫스팟 위치 결과가 유효하지 않습니다.");
    }
    consumedKeys.add(location.key);
    if (location.x < 0 || location.x > 1 || location.y < 0 || location.y > 1 || location.radius <= 0) {
      throw new ValidationError("핫스팟 좌표가 이미지 밖에 있습니다.");
    }
    const radius = Math.max(location.radius, minRadius);
    if (location.x - radius < 0 || location.x + radius > 1 || location.y - radius < 0 || location.y + radius > 1) {
      throw new ValidationError("핫스팟 클릭 영역이 이미지 밖에 있습니다.");
    }
    const overlaps = positioned.some(
      (other) => Math.hypot(other.x - location.x, other.y - location.y) < other.radius + radius,
    );
    if (overlaps) throw new ValidationError("핫스팟 클릭 영역이 겹칩니다.");
    positioned.push({ ...draft, x: location.x, y: location.y, radius });
  }

  if (positioned.length !== hotspots.length) {
    throw new ValidationError("일부 핫스팟 위치를 찾지 못했습니다.");
  }
  return positioned;
}

export async function locateHotspots(
  image: GeneratedImage,
  hotspots: HotspotDraft[],
  signal: AbortSignal,
  transport: Transport = openRouterFetch,
): Promise<PositionedHotspot[]> {
  if (hotspots.length === 0) return [];
  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const raw = await requestHotspotLocations(image, hotspots, signal, transport);
      return validateHotspotLocations(raw, hotspots);
    } catch (error) {
      lastError = error;
      if (signal.aborted) throw error;
    }
  }
  throw lastError instanceof Error ? lastError : new ValidationError("핫스팟 위치를 분석하지 못했습니다.");
}
