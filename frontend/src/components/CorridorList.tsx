import { useMemo, useRef, useState, type KeyboardEvent } from "react";
import { TrendingDown, TrendingUp } from "lucide-react";
import type { CorridorData, RiskLevel } from "../types";
import { LEVELS, RISK, formatVisibility, trendOf } from "../lib/risk";

interface CorridorListProps {
  corridors: CorridorData[];
  selectedId: string | null;
  loading: boolean;
  onSelect: (id: string) => void;
}

type SortMode = "route" | "risk";

function summarize(corridors: CorridorData[]): string {
  const counts = new Map<RiskLevel, number>();
  corridors.forEach((c) => counts.set(c.risk_level, (counts.get(c.risk_level) ?? 0) + 1));
  return [...LEVELS]
    .reverse()
    .filter((l) => counts.get(l))
    .map((l) => `${counts.get(l)} ${RISK[l].label.toLowerCase()}`)
    .join(", ");
}

export function CorridorList({ corridors, selectedId, loading, onSelect }: CorridorListProps) {
  const [sort, setSort] = useState<SortMode>("route");
  const listRef = useRef<HTMLDivElement>(null);

  const ordered = useMemo(() => {
    if (sort === "route") return corridors;
    return [...corridors].sort((a, b) => b.risk_score - a.risk_score);
  }, [corridors, sort]);

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const keys = ["ArrowDown", "ArrowUp", "ArrowRight", "ArrowLeft"];
    if (!keys.includes(e.key)) return;
    const rows = Array.from(listRef.current?.querySelectorAll<HTMLButtonElement>("[data-row]") ?? []);
    const i = rows.indexOf(document.activeElement as HTMLButtonElement);
    if (i < 0) return;
    e.preventDefault();
    const next = e.key === "ArrowDown" || e.key === "ArrowRight" ? i + 1 : i - 1;
    rows[(next + rows.length) % rows.length]?.focus();
  }

  return (
    <div className="flex flex-col gap-3 p-3 xl:p-4">
      <div className="px-1">
        <div className="flex items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-[26px] font-semibold leading-none">
              {corridors.length ? `${corridors.length} highways` : loading ? "7 highways" : "Highways"}
            </h2>
            <p className="mt-1 min-h-[18px] text-[12px] text-fog-500">
              {loading ? "Reading the atmosphere\u2026" : corridors.length ? summarize(corridors) : "No readings yet"}
            </p>
          </div>
          <div role="group" aria-label="Sort highways" className="flex rounded-lg bg-fog-100 p-0.5 text-[12px]">
            {(
              [
                ["route", "Route"],
                ["risk", "Risk"],
              ] as const
            ).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                aria-pressed={sort === mode}
                onClick={() => setSort(mode)}
                className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                  sort === mode ? "bg-white text-ink shadow-sm" : "text-fog-500 hover:text-ink"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-3 flex gap-1" aria-hidden={loading}>
          {loading
            ? Array.from({ length: 7 }).map((_, i) => <div key={i} className="skeleton h-1.5 flex-1" />)
            : ordered.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  tabIndex={-1}
                  onClick={() => onSelect(c.id)}
                  title={`${c.name}: ${RISK[c.risk_level].label}`}
                  aria-label={`${c.name}: ${RISK[c.risk_level].label}`}
                  className="h-1.5 flex-1 rounded-full transition-opacity hover:opacity-100"
                  style={{ background: RISK[c.risk_level].fill, opacity: c.id === selectedId ? 1 : 0.55 }}
                />
              ))}
        </div>
      </div>

      <div
        ref={listRef}
        onKeyDown={onKeyDown}
        className="scroll-thin flex gap-1.5 overflow-x-auto pb-1 xl:flex-col xl:overflow-x-visible xl:pb-0"
      >
        {loading
          ? Array.from({ length: 7 }).map((_, i) => (
              <div key={i} className="skeleton h-[78px] min-w-[212px] xl:min-w-0" />
            ))
          : ordered.map((c) => {
              const tone = RISK[c.risk_level];
              const active = c.id === selectedId;
              const trend = trendOf(c.previous_level, c.risk_level);
              return (
                <button
                  key={c.id}
                  data-row
                  type="button"
                  onClick={() => onSelect(c.id)}
                  aria-pressed={active}
                  aria-label={`${c.name}, ${tone.label} risk, score ${c.risk_score}`}
                  className={`relative flex min-w-[212px] flex-col gap-0.5 rounded-xl py-2.5 pl-4 pr-3.5 text-left transition-[background-color,box-shadow] xl:min-w-0 ${
                    active
                      ? "bg-white shadow-[0_0_0_1px_var(--color-fog-300),0_8px_20px_-10px_rgba(14,26,35,0.28)]"
                      : "hover:bg-white/70"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className="absolute bottom-2.5 left-1.5 top-2.5 w-1 rounded-full"
                    style={{ background: tone.fill }}
                  />
                  <span className="flex items-baseline justify-between gap-3">
                    <span className="truncate text-[15px] font-semibold">{c.name}</span>
                    <span
                      className="font-display text-[30px] font-bold leading-none tabular-nums"
                      style={{ color: tone.ink }}
                    >
                      {c.risk_score}
                    </span>
                  </span>
                  <span className="flex items-center justify-between gap-2 text-[12px] text-fog-500">
                    <span className="truncate">
                      {c.highway}, {c.length_km} km
                    </span>
                    <span className="font-semibold" style={{ color: tone.ink }}>
                      {tone.label}
                    </span>
                  </span>
                  <span className="flex items-center justify-between gap-2 text-[12px] text-fog-500">
                    <span>Visibility {formatVisibility(c.meteorology.visibility_m)}</span>
                    {trend !== "same" && (
                      <span className="flex items-center gap-1" style={{ color: tone.ink }}>
                        {trend === "up" ? <TrendingUp className="h-3.5 w-3.5" /> : <TrendingDown className="h-3.5 w-3.5" />}
                        from {RISK[c.previous_level].label}
                      </span>
                    )}
                  </span>
                </button>
              );
            })}
      </div>
    </div>
  );
}
