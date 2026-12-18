import { useRef, type KeyboardEvent } from "react";
import { clamp, formatIST, formatVisibility, signed, visibilityClass } from "../lib/risk";
import type { AirFrame } from "./AtmosphereColumn";

interface ForecastStripProps {
  frames: AirFrame[];
  activeKey: string;
  onSelect: (key: string) => void;
}

const BAR_H = 44;

export function ForecastStrip({ frames, activeKey, onSelect }: ForecastStripProps) {
  const ref = useRef<HTMLDivElement>(null);
  const maxVis = Math.max(2000, ...frames.map((f) => f.visibilityM));
  const fogLine = (1000 / maxVis) * 100;

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const i = frames.findIndex((f) => f.key === activeKey);
    const next = clamp(i + (e.key === "ArrowRight" ? 1 : -1), 0, frames.length - 1);
    onSelect(frames[next].key);
    ref.current?.querySelectorAll<HTMLButtonElement>("button")[next]?.focus();
  }

  return (
    <div>
      <div
        ref={ref}
        role="radiogroup"
        aria-label="Hour to show"
        onKeyDown={onKeyDown}
        className="relative grid gap-1"
        style={{ gridTemplateColumns: `repeat(${frames.length}, minmax(0, 1fr))` }}
      >
        {frames.map((f) => {
          const active = f.key === activeKey;
          const cls = visibilityClass(f.visibilityM);
          const pct = clamp((f.visibilityM / maxVis) * 100, 5, 100);
          return (
            <button
              key={f.key}
              type="button"
              role="radio"
              aria-checked={active}
              tabIndex={active ? 0 : -1}
              onClick={() => onSelect(f.key)}
              aria-label={`${f.label === "Now" ? "Now" : formatIST(f.timeIso) + " IST"}: visibility ${formatVisibility(f.visibilityM)}, inversion ${signed(f.deltaC)} degrees`}
              className={`flex flex-col items-center gap-1 rounded-lg px-0.5 pb-1.5 pt-2 text-[11px] transition-colors ${
                active ? "bg-white/12 shadow-[inset_0_2px_0_#F3B63F]" : "hover:bg-white/6"
              }`}
            >
              <span className={`font-semibold tabular-nums ${active ? "text-white" : "text-[#9DB0BD]"}`}>
                {f.label === "Now" ? "Now" : formatIST(f.timeIso)}
              </span>
              <span className="relative flex w-full items-end justify-center" style={{ height: BAR_H }}>
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-[-2px] border-t border-dashed border-white/35"
                  style={{ bottom: `${fogLine}%` }}
                />
                <span
                  className="w-3.5 rounded-[3px] transition-[height] duration-500"
                  style={{ height: `${pct}%`, background: cls.color, opacity: active ? 1 : 0.7 }}
                />
              </span>
              <span className={`tabular-nums ${active ? "text-white" : "text-[#C3D0D9]"}`}>
                {formatVisibility(f.visibilityM)}
              </span>
              <span className="tabular-nums text-lamp/90">{signed(f.deltaC)}&deg;</span>
            </button>
          );
        })}
      </div>
      <p className="mt-2 text-[11px] leading-snug text-[#9DB0BD]">
        Bars show visibility. Below the dashed 1 km line it counts as fog. Amber numbers are the
        inversion strength in &deg;C. Times are IST.
      </p>
    </div>
  );
}
