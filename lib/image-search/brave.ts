import type { PlaceImage } from "@/lib/trips/types";

export class ImageSearchError extends Error {
  constructor(message = "이미지 검색에 실패했습니다.") {
    super(message);
    this.name = "ImageSearchError";
  }
}

interface BraveImageResult {
  title?: string;
  url?: string;
  source?: string;
  width?: number;
  height?: number;
  thumbnail?: { src?: string };
  properties?: { url?: string };
}

interface BraveResponse {
  results?: BraveImageResult[];
}

export interface ImageSearchProvider {
  search(query: string, limit: number, signal: AbortSignal): Promise<PlaceImage[]>;
}

export class BraveImageSearchProvider implements ImageSearchProvider {
  constructor(private readonly apiKey = process.env.BRAVE_SEARCH_API_KEY ?? "") {}

  async search(query: string, limit: number, signal: AbortSignal): Promise<PlaceImage[]> {
    if (!this.apiKey) throw new ImageSearchError("BRAVE_SEARCH_API_KEY is not configured");
    const url = new URL("https://api.search.brave.com/res/v1/images/search");
    url.searchParams.set("q", query);
    url.searchParams.set("count", String(Math.max(1, Math.min(limit, 20))));
    url.searchParams.set("safesearch", "strict");

    const response = await fetch(url, {
      signal,
      headers: { Accept: "application/json", "X-Subscription-Token": this.apiKey },
    });
    if (!response.ok) throw new ImageSearchError(`Image search failed with status ${response.status}`);
    const payload = (await response.json()) as BraveResponse;
    const seen = new Set<string>();
    const images: PlaceImage[] = [];

    for (const result of payload.results ?? []) {
      const thumbnailUrl = result.thumbnail?.src;
      const sourcePageUrl = result.url ?? result.properties?.url;
      if (!thumbnailUrl || !sourcePageUrl || seen.has(sourcePageUrl)) continue;
      seen.add(sourcePageUrl);
      images.push({
        id: `${sourcePageUrl}-${images.length}`,
        thumbnailUrl,
        imageUrl: result.properties?.url ?? sourcePageUrl,
        sourcePageUrl,
        sourceName: result.source ?? new URL(sourcePageUrl).hostname,
        width: result.width,
        height: result.height,
        provider: "brave",
        license: "unknown",
        attribution: result.source ?? new URL(sourcePageUrl).hostname,
      });
      if (images.length >= limit) break;
    }
    return images;
  }
}
