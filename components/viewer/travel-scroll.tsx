"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { Hotspot, TripDetails } from "@/lib/trips/types";
import { SceneCanvas } from "./scene-canvas";
import { SceneNavigation } from "./scene-navigation";
import { HotspotDetail } from "./hotspot-detail";
import { VersionHistory } from "./version-history";
import { RegenerationControls } from "./regeneration-controls";
import { Modal } from "@/components/ui/modal";

function initialSceneIndex(sceneCount: number): number {
  if (typeof window === "undefined") return 0;
  const value = Number(new URLSearchParams(window.location.search).get("scene"));
  return Number.isFinite(value) && value >= 1 && value <= sceneCount ? value - 1 : 0;
}

export function TravelScroll({ trip }: { trip: TripDetails }) {
  const [activeIndex, setActiveIndex] = useState(() => initialSceneIndex(trip.scenes.length));
  const [animationEnabled, setAnimationEnabled] = useState(true);
  const [contentsOpen, setContentsOpen] = useState(false);
  const [selectedHotspot, setSelectedHotspot] = useState<Hotspot | null>(null);
  const touchStartX = useRef<number | null>(null);
  const activeScene = trip.scenes[activeIndex] ?? trip.scenes[0];

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (media.matches) setAnimationEnabled(false);
    const onChange = (event: MediaQueryListEvent) => {
      if (event.matches) setAnimationEnabled(false);
    };
    media.addEventListener?.("change", onChange);
    return () => media.removeEventListener?.("change", onChange);
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setSelectedHotspot(null);
        setContentsOpen(false);
        return;
      }
      if (selectedHotspot || contentsOpen) return;
      if (event.key === "ArrowRight") {
        setActiveIndex((index) => Math.min(index + 1, trip.scenes.length - 1));
      }
      if (event.key === "ArrowLeft") {
        setActiveIndex((index) => Math.max(index - 1, 0));
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [contentsOpen, selectedHotspot, trip.scenes.length]);

  useEffect(() => {
    const url = new URL(window.location.href);
    if (activeIndex === 0) url.searchParams.delete("scene");
    else url.searchParams.set("scene", String(activeIndex + 1));
    window.history.replaceState({}, "", url);
  }, [activeIndex]);

  if (!activeScene) return null;

  return (
    <main className="min-h-screen bg-[#f7f1e3] px-3 py-4 text-[#171411] md:px-8 md:py-6">
      <div className="mx-auto flex min-h-[calc(100vh-2rem)] w-full max-w-[1180px] flex-col justify-center gap-4">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#17141129] pb-3">
          <div className="flex items-center gap-3">
            <Link href="/trips" className="text-sm font-bold tracking-[0.12em]">여행화첩</Link>
            <span className="hidden text-xs text-[#17141166] sm:inline">{trip.destination} · {trip.duration}</span>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => setAnimationEnabled((enabled) => !enabled)} aria-pressed={animationEnabled} className="rounded-full border-2 border-[#171411] bg-[#fffcf6] px-3 py-2 text-xs font-bold">
              {animationEnabled ? "애니메이션 끄기" : "애니메이션 켜기"}
            </button>
            <button type="button" onClick={() => setContentsOpen(true)} className="rounded-full border-2 border-[#171411] bg-[#fffcf6] px-3 py-2 text-xs font-bold">목차</button>
          </div>
        </header>

        <section className="relative">
          <div data-testid="scene-stage" className="relative aspect-video w-full overflow-hidden rounded-[1.5rem] border-2 border-[#171411] bg-[#ebe1d1] shadow-[0_18px_54px_#18140e14]" onTouchStart={(event) => { touchStartX.current = event.touches[0]?.clientX ?? null; }} onTouchEnd={(event) => {
            const start = touchStartX.current;
            const end = event.changedTouches[0]?.clientX ?? start;
            touchStartX.current = null;
            if (start == null || end == null) return;
            const delta = end - start;
            if (Math.abs(delta) < 50) return;
            if (delta < 0) setActiveIndex((index) => Math.min(index + 1, trip.scenes.length - 1));
            else setActiveIndex((index) => Math.max(index - 1, 0));
          }}>
            {trip.scenes.map((scene, index) => (
              <SceneCanvas key={scene.id} scene={scene} active={index === activeIndex} animationEnabled={animationEnabled} onHotspot={setSelectedHotspot} />
            ))}
            <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-[#171411b8] to-transparent p-5 pt-16 text-[#fffcf6] md:p-8 md:pt-24">
              <div key={activeScene.id} className="animate-scene-in">
                <p className="mb-1 text-xs tracking-[0.18em] text-[#fffcf6b8]">{activeScene.region}{activeScene.day ? ` · DAY ${activeScene.day}` : ""} · {activeIndex + 1}/{trip.scenes.length}</p>
                <h1 className="text-2xl font-bold leading-tight md:text-4xl">{activeScene.title}</h1>
                <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#fffcf6d6] md:text-base">{activeScene.description}</p>
              </div>
            </div>
            {selectedHotspot ? <HotspotDetail hotspot={selectedHotspot} onClose={() => setSelectedHotspot(null)} /> : null}
          </div>
          <SceneNavigation scenes={trip.scenes} activeIndex={activeIndex} onSelect={setActiveIndex} onPrevious={() => setActiveIndex((index) => Math.max(index - 1, 0))} onNext={() => setActiveIndex((index) => Math.min(index + 1, trip.scenes.length - 1))} />
        </section>

        <footer className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#17141166]">
          <p>{trip.summary}</p>
          <p>조사 시각 {new Date(trip.generatedAt).toLocaleDateString("ko-KR")}</p>
        </footer>
        <div className="grid gap-3 md:grid-cols-2">
          <VersionHistory tripId={trip.id} versions={trip.versions} selectedVersionId={trip.currentVersionId} />
          <RegenerationControls tripId={trip.id} sceneId={activeScene.id} />
        </div>
      </div>

      {contentsOpen ? (
        <Modal label="여행 목차" onClose={() => setContentsOpen(false)} align="right" panelClassName="h-full w-full max-w-sm overflow-auto border-l-2 border-[#171411] bg-[#fffcf6] p-5 shadow-[-20px_0_60px_#1714112e]">
            <div className="mb-6 flex items-center justify-between">
              <div>
                <p className="text-xs tracking-[0.18em] text-[#657168]">CONTENTS</p>
                <h2 className="text-2xl font-bold">여행 목차</h2>
              </div>
              <button type="button" onClick={() => setContentsOpen(false)} aria-label="목차 닫기" className="grid h-10 w-10 place-items-center rounded-full border-2 border-[#171411] text-xl">×</button>
            </div>
            <ol className="grid gap-2">
              {trip.scenes.map((scene, index) => (
                <li key={scene.id}>
                  <button type="button" onClick={() => { setActiveIndex(index); setContentsOpen(false); }} className={`w-full rounded-2xl border-2 p-4 text-left ${index === activeIndex ? "border-[#171411] bg-[#f5ecde]" : "border-[#1714111f] bg-white/60"}`}>
                    <span className="mr-3 text-xs font-bold text-[#657168]">{String(index + 1).padStart(2, "0")}</span>
                    <span className="font-bold">{scene.title}</span>
                    <span className="mt-1 block text-xs text-[#657168]">{scene.region}</span>
                  </button>
                </li>
              ))}
            </ol>
        </Modal>
      ) : null}
    </main>
  );
}
