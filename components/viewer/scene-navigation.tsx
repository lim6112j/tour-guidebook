"use client";

import type { Scene } from "@/lib/trips/types";

export function SceneNavigation({
  scenes,
  activeIndex,
  onSelect,
  onPrevious,
  onNext,
}: {
  scenes: Scene[];
  activeIndex: number;
  onSelect: (index: number) => void;
  onPrevious: () => void;
  onNext: () => void;
}) {
  return (
    <div className="mt-4 flex items-center justify-between gap-3">
      <button type="button" onClick={onPrevious} disabled={activeIndex === 0} aria-label="이전 장면" className="grid h-11 w-11 flex-none place-items-center rounded-full border-2 border-[#171411] bg-[#fffcf6] text-xl disabled:opacity-30">←</button>
      <div className="flex min-w-0 flex-1 gap-2 overflow-x-auto pb-1">
        {scenes.map((scene, index) => (
          <button key={scene.id} type="button" onClick={() => onSelect(index)} aria-label={`${index + 1}장 ${scene.title}`} aria-current={index === activeIndex ? "page" : undefined} className={`relative h-14 w-24 flex-none overflow-hidden rounded-lg border-2 ${index === activeIndex ? "border-[#171411]" : "border-[#17141133]"}`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/api/assets/${scene.backgroundAssetKey}`} alt="" className="h-full w-full object-cover" />
            <span className="absolute bottom-1 left-1 rounded bg-[#171411b8] px-1.5 py-0.5 text-[10px] font-bold text-white">{index + 1}</span>
          </button>
        ))}
      </div>
      <button type="button" onClick={onNext} disabled={activeIndex === scenes.length - 1} aria-label="다음 장면" className="grid h-11 w-11 flex-none place-items-center rounded-full border-2 border-[#171411] bg-[#fffcf6] text-xl disabled:opacity-30">→</button>
    </div>
  );
}
