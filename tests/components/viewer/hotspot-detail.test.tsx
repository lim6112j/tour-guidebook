import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { HotspotDetail } from "@/components/viewer/hotspot-detail";
import type { Hotspot } from "@/lib/trips/types";

afterEach(cleanup);

const source = { id: "s1", url: "https://example.com/research", title: "관광협회", checkedAt: "2026-12-04T00:00:00.000Z", purpose: "place" as const };
const base: Hotspot = {
  id: "h1", key: "onsen", name: "유후인 온천", description: "조용한 온천", x: 0.5, y: 0.5, radius: 0.08,
  sources: [source], images: [],
};

describe("HotspotDetail", () => {
  it("shows research sources even when no search image exists", () => {
    render(<HotspotDetail hotspot={base} onClose={() => undefined} />);
    expect(screen.getByRole("link", { name: /연구 출처/ })).toHaveAttribute("href", "https://example.com/research");
    expect(screen.getByText("이미지가 없습니다")).toBeInTheDocument();
  });

  it("shows all image thumbnails and provenance", () => {
    const hotspot: Hotspot = {
      ...base,
      images: [
        { id: "i1", thumbnailUrl: "/a.jpg", imageUrl: "/a.jpg", sourcePageUrl: "https://example.com/a", sourceName: "A", provider: "brave", license: "unknown", attribution: "A" },
        { id: "i2", thumbnailUrl: "/b.jpg", imageUrl: "/b.jpg", sourcePageUrl: "https://example.com/b", sourceName: "B", provider: "brave", license: "unknown", attribution: "B" },
      ],
    };
    render(<HotspotDetail hotspot={hotspot} onClose={() => undefined} />);
    expect(screen.getByRole("img", { name: "유후인 온천 사진 1" })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "유후인 온천 썸네일 2" })).toBeInTheDocument();
    expect(screen.getByText(/검색 이미지의 재사용 권한은 제공처 정책을 확인/)).toBeInTheDocument();
  });
});
