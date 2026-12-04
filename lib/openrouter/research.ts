import { openRouterFetch } from "./client";
import { openRouterResearchJsonSchema, researchDraftSchema } from "@/lib/trips/validation";
import { ProviderTimeoutError, ValidationError } from "@/lib/trips/errors";
import type { ResearchDraft, TripRequest } from "@/lib/trips/types";

export interface ResearchProvider {
  research(request: TripRequest, signal: AbortSignal): Promise<ResearchDraft>;
}

type Transport = typeof openRouterFetch;

interface ChatCompletionResponse {
  choices?: Array<{ message?: { content?: string } }>;
}

function stripNullProperties(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stripNullProperties);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>)
      .filter(([, item]) => item !== null)
      .map(([key, item]) => [key, stripNullProperties(item)]),
  );
}

export class OpenRouterResearchProvider implements ResearchProvider {
  constructor(
    private readonly transport: Transport = openRouterFetch,
    private readonly model = process.env.OPENROUTER_TEXT_MODEL ?? "openai/gpt-4o-mini",
  ) {}

  async research(request: TripRequest, signal: AbortSignal): Promise<ResearchDraft> {
    const prompt = [
      "당신은 한국어 여행 편집자입니다. 실시간 웹검색을 사용해 여행 정보를 조사하세요.",
      "가격·영업시간·예약 정보에는 반드시 원문 출처와 확인 시각을 포함하세요.",
      "장면은 1~8개, 장면별 핫스팟은 1~6개로 구성하세요.",
      "배경 이미지용 프롬프트는 특정 스튜디오의 캐릭터·로고 없이 수채화 애니메이션 분위기로 작성하세요.",
      `현재 시각: ${new Date().toISOString()}`,
      `여행 요청: ${JSON.stringify(request)}`,
    ].join("\n");

    let response: Response;
    try {
      response = await this.transport("/chat/completions", {
        method: "POST",
        signal,
        body: JSON.stringify({
          model: this.model,
          temperature: 0.2,
          messages: [
            { role: "system", content: "Return only JSON matching the requested schema. Ground every place in web sources." },
            { role: "user", content: prompt },
          ],
          plugins: [{ id: "web", max_results: 5 }],
          response_format: {
            type: "json_schema",
            json_schema: {
              name: "travel_research",
              strict: true,
              schema: openRouterResearchJsonSchema,
            },
          },
        }),
      });
    } catch (error) {
      if (signal.aborted || (error instanceof DOMException && error.name === "AbortError")) {
        throw new ProviderTimeoutError();
      }
      throw error;
    }

    if (!response.ok) throw new Error(`OpenRouter research failed with status ${response.status}`);
    const payload = (await response.json()) as ChatCompletionResponse;
    const content = payload.choices?.[0]?.message?.content;
    if (!content) throw new ValidationError("AI 여행 조사 결과가 비어 있습니다.");

    let json: unknown;
    try {
      json = JSON.parse(content);
    } catch {
      throw new ValidationError("AI 여행 조사 결과를 해석하지 못했습니다.");
    }
    return researchDraftSchema.parse(stripNullProperties(json));
  }
}
