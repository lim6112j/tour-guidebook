import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { TripDetails } from "@/lib/trips/types";
import { TravelScroll } from "@/components/viewer/travel-scroll";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

const trip: TripDetails = {
  id: "trip-1",
  title: "규슈 온천 화첩",
  destination: "규슈",
  duration: "3박 4일",
  status: "ready",
  currentVersionId: "version-1",
  versions: [{ id: "version-1", versionNumber: 1, status: "ready", createdAt: "2026-12-04T00:00:00.000Z", isCurrent: true }],
  summary: "조용한 온천 여행",
  days: [],
  sources: [],
  warnings: [],
  generatedAt: "2026-12-04T00:00:00.000Z",
  scenes: [
    {
      id: "scene-1",
      order: 1,
      title: "유후인에 내리다",
      description: "낙엽이 떨어지는 온천 마을",
      region: "유후인",
      motionPreset: "leaves",
      backgroundAssetKey: "assets/scene-1.svg",
      hotspots: [
        {
          id: "hotspot-1",
          key: "onsen",
          name: "유후인 온천",
          description: "조용한 노천 온천",
          x: 0.4,
          y: 0.6,
          radius: 0.08,
          sources: [{ id: "s1", url: "https://example.com/onsen", title: "관광협회", checkedAt: "2026-12-04T00:00:00.000Z", purpose: "place" }],
          images: [{ id: "i1", thumbnailUrl: "/api/assets/thumb-1.jpg", imageUrl: "https://example.com/full.jpg", sourcePageUrl: "https://example.com/photo", sourceName: "example" }],
        },
      ],
    },
    {
      id: "scene-2",
      order: 2,
      title: "벳푸의 저녁",
      description: "김 모락피어오르는 온천 거리",
      region: "벳푸",
      motionPreset: "steam",
      backgroundAssetKey: "assets/scene-2.svg",
      hotspots: [],
    },
    {
      id: "scene-3",
      order: 3,
      title: "구로카와의 아침",
      description: "물결이 반짝이는 계곡",
      region: "구로카와",
      motionPreset: "water",
      backgroundAssetKey: "assets/scene-3.svg",
      hotspots: [],
    },
  ],
};

beforeEach(() => {
  window.history.replaceState({}, "", "/trips/trip-1");
  vi.stubGlobal("matchMedia", vi.fn().mockImplementation((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })));
  vi.stubGlobal("fetch", vi.fn());
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("TravelScroll", () => {
  it("moves between scenes with buttons and keyboard", () => {
    render(<TravelScroll trip={trip} />);
    expect(screen.getByRole("heading", { name: "유후인에 내리다" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "다음 장면" }));
    expect(screen.getByRole("heading", { name: "벳푸의 저녁" })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(screen.getByRole("heading", { name: "구로카와의 아침" })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "ArrowLeft" });
    expect(screen.getByRole("heading", { name: "벳푸의 저녁" })).toBeInTheDocument();
  });

  it("jumps to a scene from the contents drawer", () => {
    render(<TravelScroll trip={trip} />);
    fireEvent.click(screen.getByRole("button", { name: "목차" }));
    const contents = screen.getByRole("dialog", { name: "여행 목차" });
    fireEvent.click(within(contents).getByRole("button", { name: /구로카와의 아침/ }));
    expect(screen.getByRole("heading", { name: "구로카와의 아침" })).toBeInTheDocument();
  });

  it("opens real images and sources from a hotspot", () => {
    render(<TravelScroll trip={trip} />);
    fireEvent.click(screen.getByRole("button", { name: "유후인 온천 핫스팟" }));
    const dialog = screen.getByRole("dialog", { name: "유후인 온천" });
    expect(dialog).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "유후인 온천 사진 1" })).toHaveAttribute("src", "/api/assets/thumb-1.jpg");
    expect(screen.getByRole("link", { name: "원문 출처" })).toHaveAttribute("href", "https://example.com/photo");
  });

  it("disables motion with the toggle", () => {
    render(<TravelScroll trip={trip} />);
    expect(screen.getByTestId("motion-layer")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "애니메이션 끄기" }));
    expect(screen.queryByTestId("motion-layer")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "애니메이션 켜기" })).toHaveAttribute("aria-pressed", "false");
  });

  it("respects prefers-reduced-motion", async () => {
    vi.mocked(matchMedia).mockImplementation((query: string) => ({
      matches: query.includes("prefers-reduced-motion"),
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));
    render(<TravelScroll trip={trip} />);
    await waitFor(() => expect(screen.queryByTestId("motion-layer")).not.toBeInTheDocument());
  });

  it("supports swipe gestures", () => {
    render(<TravelScroll trip={trip} />);
    const stage = screen.getByTestId("scene-stage");
    fireEvent.touchStart(stage, { touches: [{ clientX: 200, clientY: 100 }] });
    fireEvent.touchEnd(stage, { changedTouches: [{ clientX: 50, clientY: 100 }] });
    expect(screen.getByRole("heading", { name: "벳푸의 저녁" })).toBeInTheDocument();
  });

  it("does not fetch when switching between loaded scenes", () => {
    render(<TravelScroll trip={trip} />);
    fireEvent.click(screen.getByRole("button", { name: "다음 장면" }));
    fireEvent.click(screen.getByRole("button", { name: "다음 장면" }));
    expect(fetch).not.toHaveBeenCalled();
  });
});
