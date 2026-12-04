"use client";

import type { MotionPreset } from "@/lib/trips/types";

export function MotionLayer({ preset, disabled }: { preset: MotionPreset; disabled: boolean }) {
  if (disabled || preset === "none") return null;

  return (
    <svg data-testid="motion-layer" aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full overflow-hidden" viewBox="0 0 1024 576" preserveAspectRatio="none">
      {preset === "leaves" ? (
        <g fill="#a8652a">
          {[0, 1, 2, 3, 4, 5].map((index) => (
            <ellipse key={index} className="motion-leaf" cx={120 + index * 150} cy={-40 - index * 20} rx="10" ry="5" style={{ animationDelay: `${index * -1.7}s`, animationDuration: `${8 + index}s` }} />
          ))}
        </g>
      ) : null}
      {preset === "steam" ? (
        <g fill="none" stroke="#fffcf6" strokeWidth="10" strokeLinecap="round" opacity=".55">
          {[0, 1, 2, 3].map((index) => (
            <path key={index} className="motion-steam" d={`M${300 + index * 110} 430 C${260 + index * 110} 370 ${350 + index * 110} 340 ${300 + index * 110} 270`} style={{ animationDelay: `${index * -1.2}s` }} />
          ))}
        </g>
      ) : null}
      {preset === "water" ? (
        <g fill="none" stroke="#fffcf6" strokeWidth="4" opacity=".5">
          {[0, 1, 2, 3, 4].map((index) => (
            <path key={index} className="motion-water" d={`M${80 + index * 190} 450 q40 -18 80 0 t80 0`} style={{ animationDelay: `${index * -0.8}s` }} />
          ))}
        </g>
      ) : null}
      {preset === "clouds" ? (
        <g fill="#fffcf6" opacity=".35">
          <ellipse className="motion-cloud" cx="180" cy="120" rx="130" ry="42" />
          <ellipse className="motion-cloud motion-cloud-slow" cx="760" cy="180" rx="170" ry="52" />
        </g>
      ) : null}
      {preset === "snow" ? (
        <g fill="#fffdf8">
          {[0, 1, 2, 3, 4, 5, 6, 7].map((index) => (
            <circle key={index} className="motion-snow" cx={80 + index * 125} cy={-20} r={4 + (index % 3)} style={{ animationDelay: `${index * -1.1}s`, animationDuration: `${7 + index * 0.6}s` }} />
          ))}
        </g>
      ) : null}
      {preset === "light" ? (
        <g className="motion-light" fill="#fff7c7">
          <circle cx="780" cy="130" r="90" opacity=".28" />
          <circle cx="780" cy="130" r="46" opacity=".45" />
        </g>
      ) : null}
    </svg>
  );
}
