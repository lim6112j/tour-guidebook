import { describe, expect, it, vi } from "vitest";

const fetchMock = vi.fn();
vi.stubGlobal("fetch", fetchMock);

import { BraveImageSearchProvider } from "@/lib/image-search/brave";

function response(results: unknown[]) {
  return new Response(JSON.stringify({ results }), { status: 200 });
}

describe("BraveImageSearchProvider", () => {
  it("maps thumbnails and original pages", async () => {
    fetchMock.mockResolvedValue(
      response([
        {
          title: "유후인 온천",
          url: "https://example.com/photo",
          source: "example.com",
          width: 1200,
          height: 800,
          thumbnail: { src: "https://imgs.search.com/thumb.jpg" },
        },
      ]),
    );
    const provider = new BraveImageSearchProvider("test-key");
    const images = await provider.search("규슈 온천", 3, new AbortController().signal);

    expect(images).toHaveLength(1);
    expect(images[0]).toMatchObject({
      thumbnailUrl: "https://imgs.search.com/thumb.jpg",
      imageUrl: "https://example.com/photo",
      sourcePageUrl: "https://example.com/photo",
      sourceName: "example.com",
    });
  });

  it("drops missing thumbnails and duplicate pages", async () => {
    fetchMock.mockResolvedValue(
      response([
        { title: "no thumb", url: "https://example.com/a", source: "a" },
        { title: "first", url: "https://example.com/b", source: "b", thumbnail: { src: "https://imgs.search.com/b.jpg" } },
        { title: "duplicate", url: "https://example.com/b", source: "b", thumbnail: { src: "https://imgs.search.com/b2.jpg" } },
      ]),
    );
    const images = await new BraveImageSearchProvider("test-key").search("온천", 3, new AbortController().signal);
    expect(images).toHaveLength(1);
  });

  it("raises a typed error on rate limiting", async () => {
    fetchMock.mockResolvedValue(new Response("limited", { status: 429 }));
    await expect(
      new BraveImageSearchProvider("test-key").search("온천", 3, new AbortController().signal),
    ).rejects.toMatchObject({ name: "ImageSearchError" });
  });
});
