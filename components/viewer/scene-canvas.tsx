"use client";

import type { Hotspot, Scene } from "@/lib/trips/types";
import { MotionLayer } from "./motion-layer";

export function SceneCanvas({
  scene,
  active,
  animationEnabled,
  onHotspot,
}: {
  scene: Scene;
  active: boolean;
  animationEnabled: boolean;
  onHotspot: (hotspot: Hotspot) => void;
}) {
  return (
    <div
      aria-hidden={!active}
      className={`absolute inset-0 transition-opacity duration-500 ${active ? "opacity-100" : "pointer-events-none opacity-0"}`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/api/assets/${scene.backgroundAssetKey}`} alt={`${scene.title} 배경`} className="h-full w-full object-cover" draggable={false} />
      <div className="absolute inset-0 bg-gradient-to-t from-[#17141155] via-transparent to-transparent" />
      {active ? <MotionLayer preset={scene.motionPreset} disabled={!animationEnabled} /> : null}
      {active ? scene.hotspots.map((hotspot) => (
        <button
          key={hotspot.id}
          type="button"
          aria-label={`${hotspot.name} 핫스팟`}
          onClick={() => onHotspot(hotspot)}
          className="absolute z-10 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-[#171411] bg-[#fffcf6]/25 shadow-[0_0_0_2px_#fffcf6] transition hover:scale-110 focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-4 focus-visible:outline-[#fffcf6]"
          style={{ left: `${hotspot.x * 100}%`, top: `${hotspot.y * 100}%`, width: `max(44px, ${hotspot.radius * 200}%)`, aspectRatio: "1" }}
        >
          <span className="sr-only">{hotspot.name}</span>
        </button>
      )) : null}
    </div>
  );
}
