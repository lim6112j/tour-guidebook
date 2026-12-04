import { z } from "zod";
import { INTERESTS, TRANSPORT_MODES, type TripRequest } from "./types";
import { ValidationError } from "./errors";

export const MAX_REQUEST_CHARS = 2000;

const tripRequestSchema = z.object({
  destination: z.string().trim().min(1).max(100),
  requestText: z.string().trim().max(MAX_REQUEST_CHARS).default(""),
  duration: z.string().trim().min(1).max(50),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  travelers: z.number().int().min(1).max(20),
  budgetKrw: z.number().int().min(0).max(1_000_000_000).optional(),
  transport: z.enum(TRANSPORT_MODES),
  interests: z.array(z.enum(INTERESTS)).min(1).max(INTERESTS.length),
});

export function parseTripRequest(input: unknown): TripRequest {
  const result = tripRequestSchema.safeParse(input);
  if (!result.success) {
    throw new ValidationError("여행 요청값을 확인해 주세요.");
  }

  const selected = new Set(result.data.interests);
  return {
    ...result.data,
    interests: INTERESTS.filter((interest) => selected.has(interest)),
  };
}

const sourceSchema = z.object({
  id: z.string().min(1),
  url: z.string().url(),
  title: z.string().min(1),
  publishedAt: z.string().optional(),
  checkedAt: z.string().datetime(),
  purpose: z.enum(["place", "price", "hours", "transport", "general"]),
});

const hotspotDraftSchema = z.object({
  key: z.string().min(1),
  name: z.string().min(1),
  nameJa: z.string().optional(),
  description: z.string().min(1),
  address: z.string().optional(),
  mapUrl: z.string().url().optional(),
  estimatedCost: z.string().optional(),
  duration: z.string().optional(),
  sources: z.array(sourceSchema).min(1).max(5),
});

const sceneDraftSchema = z.object({
  key: z.string().min(1),
  order: z.number().int().min(1),
  title: z.string().min(1),
  description: z.string().min(1),
  region: z.string().min(1),
  day: z.number().int().min(1).optional(),
  motionPreset: z.enum(["leaves", "steam", "water", "clouds", "snow", "light", "none"]),
  imagePrompt: z.string().min(1),
  hotspots: z.array(hotspotDraftSchema).min(1).max(6),
});

export const researchDraftSchema = z
  .object({
    destination: z.string().min(1),
    summary: z.string().min(1),
    days: z
      .array(
        z.object({
          day: z.number().int().min(1),
          title: z.string().min(1),
          summary: z.string().min(1),
          sceneKeys: z.array(z.string().min(1)).min(1),
        }),
      )
      .min(1)
      .max(14),
    scenes: z.array(sceneDraftSchema).min(1).max(8),
    sources: z.array(sourceSchema).max(50),
  })
  .superRefine((value, ctx) => {
    const sceneKeys = new Set<string>();
    for (const scene of value.scenes) {
      if (sceneKeys.has(scene.key)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Duplicate scene key", path: ["scenes"] });
      }
      sceneKeys.add(scene.key);
      const hotspotKeys = new Set<string>();
      for (const hotspot of scene.hotspots) {
        if (hotspotKeys.has(hotspot.key)) {
          ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Duplicate hotspot key", path: ["scenes"] });
        }
        hotspotKeys.add(hotspot.key);
      }
    }
  });

const researchDraftJsonSchema = z.toJSONSchema(researchDraftSchema, {
  target: "draft-7",
});

function makeNullable(schema: Record<string, unknown>): Record<string, unknown> {
  if (Array.isArray(schema.anyOf)) {
    return { ...schema, anyOf: [...schema.anyOf, { type: "null" }] };
  }
  if (Array.isArray(schema.oneOf)) {
    return { ...schema, oneOf: [...schema.oneOf, { type: "null" }] };
  }
  if (typeof schema.type === "string") {
    return { ...schema, type: [schema.type, "null"] };
  }
  if (Array.isArray(schema.type)) {
    return { ...schema, type: schema.type.includes("null") ? schema.type : [...schema.type, "null"] };
  }
  return { anyOf: [schema, { type: "null" }] };
}

function toOpenRouterStrictSchema(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(toOpenRouterStrictSchema);
  if (!value || typeof value !== "object") return value;

  const node = value as Record<string, unknown>;
  const result: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(node)) {
    if (key === "format" || key === "$schema") continue;
    result[key] = toOpenRouterStrictSchema(item);
  }

  if (result.properties && typeof result.properties === "object") {
    const properties = result.properties as Record<string, unknown>;
    const required = new Set(Array.isArray(node.required) ? node.required : []);
    const strictProperties: Record<string, unknown> = {};
    for (const [key, property] of Object.entries(properties)) {
      const transformed = property as Record<string, unknown>;
      strictProperties[key] = required.has(key) ? transformed : makeNullable(transformed);
    }
    result.properties = strictProperties;
    result.required = Object.keys(strictProperties);
    result.additionalProperties = false;
  }
  return result;
}

export const openRouterResearchJsonSchema = toOpenRouterStrictSchema(researchDraftJsonSchema) as Record<string, unknown>;
