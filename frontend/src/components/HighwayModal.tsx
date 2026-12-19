import { useMemo, useState } from "react";
import { CloudFog, Flame, Navigation, Sparkles, Thermometer } from "lucide-react";
import type { CorridorData } from "../types";
import { RISK, compass, formatIST, formatVisibility, signed, visibilityClass } from "../lib/risk";
import type { AdvisoryState } from "./Advisory";
import type { AirFrame } from "./AtmosphereColumn";
import { Dialog } from "./Dialog";
import { ForecastStrip } from "./ForecastStrip";

interface HighwayModalProps {
  corridor: CorridorData | null;
  advisory: AdvisoryState;
  snapshotAgeMinutes: number;
  onClose: () => void;
  onRetryAdvisory: () => void;
}

function verdictTitle(level: CorridorData["risk_level"]): string {
  if (level === "LOW") return "Safe to drive";
  if (level === "MODERATE") return "Drive with caution";
  if (level === "HIGH") return "Heavy fog danger";
  return "Severe — avoid travel";
}

export function HighwayModal({
  corridor,
  advisory,
  snapshotAgeMinutes,
  onClose,
  onRetryAdvisory,
}: HighwayModalProps) {
  const [pickKey, setPickKey] = useState<string | null>(null);

  const frames = useMemo<AirFrame[]>(() => {
    if (!corridor) return [];
    const m = corridor.meteorology;
    const pts = m.forecast_6h ?? [];
    if (pts.length > 0) {
      return [...pts]
        .sort((a, b) => a.time_utc.localeCompare(b.time_utc))
        .map<AirFrame>((p) => ({
          key: p.time_utc,
          label: p.time_utc === m.forecast_time_utc ? "Peak" : formatIST(p.time_utc),
          timeIso: p.time_utc,
          deltaC: p.inversion_delta_c,
          dewDepC: p.dew_depression_c,
          visibilityM: p.visibility_m,
          pm25: p.pm25_ugm3,
        }));
    }
    return [
      {
        key: m.forecast_time_utc,
        label: "Peak",
        timeIso: m.forecast_time_utc,
        deltaC: corridor.physics.inversion_delta_c,
        dewDepC: corridor.physics.dew_point_depression_c,
        visibilityM: m.visibility_m,
        pm25: m.pm25_ugm3,
      },
    ];
  }, [corridor]);

  if (!corridor) return null;

  const tone = RISK[corridor.risk_level];
  const p = corridor.physics;
  const m = corridor.meteorology;
  const visCls = visibilityClass(m.visibility_m);
  const activeKey =
    pickKey && frames.some((f) => f.key === pickKey)
      ? pickKey
      : frames.some((f) => f.key === m.forecast_time_utc)
        ? m.forecast_time_utc
        : frames[0]?.key ?? "";
  const activeFrame = frames.find((f) => f.key === activeKey) ?? frames[0];

  const paragraphs = (advisory.data?.advisory ?? "")
    .split(/\n{1,}/)
    .map((s) => s.trim())
    .filter(Boolean);

  return (
    <Dialog open={Boolean(corridor)} onClose={onClose} titleId="hw-modal-title" widthClass="max-w-2xl">
      {/* Header */}
      <div className="pr-8">
        <div className="flex flex-wrap items-center gap-2 text-[12px] text-fog-500">
          <span className="rounded-md border border-fog-300 bg-fog-50 px-2 py-0.5 font-semibold text-ink">
            {corridor.highway}
          </span>
          <span>{corridor.length_km} km</span>
          <span>&middot;</span>
          <span>Updated {Math.round(snapshotAgeMinutes)} min ago</span>
        </div>
        <h2 id="hw-modal-title" className="mt-1.5 font-display text-[32px] font-bold leading-none text-ink">
          {corridor.name}
        </h2>
      </div>

      {/* Tactile 3D Verdict Banner */}
      <div
        className="mt-4 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-black/5 p-4 shadow-[0_10px_25px_-10px_rgba(14,26,35,0.2)]"
        style={{ background: `${tone.fill}14` }}
      >
        <div>
          <div className="font-display text-[26px] font-bold leading-none" style={{ color: tone.ink }}>
            {verdictTitle(corridor.risk_level)}
          </div>
          <div className="mt-1.5 text-[14px] font-medium text-ink">
            Right now ({formatIST(m.forecast_time_utc)} IST): see{" "}
            <strong style={{ color: visCls.color === "#5CC2A5" ? "#17705B" : "#A63410" }}>
              {formatVisibility(m.visibility_m)}
            </strong>{" "}
            ahead{corridor.risk_level === "LOW" || m.visibility_m < 1000 ? ` · ${visCls.label}` : ""}
          </div>
          {m.peak_6h && m.peak_6h.time_utc !== m.forecast_time_utc && m.peak_6h.visibility_m < m.visibility_m && (
            <div className="mt-1 text-[12px] text-fog-700">
              Next 6h heads-up: drops to <strong>{formatVisibility(m.peak_6h.visibility_m)}</strong> around{" "}
              <strong>{formatIST(m.peak_6h.time_utc)} IST</strong>
            </div>
          )}
        </div>
        <div
          className="flex h-16 w-20 flex-col items-center justify-center rounded-xl shadow-md"
          style={{ background: tone.fill, color: tone.on }}
        >
          <span className="font-display text-[32px] font-bold leading-none tabular-nums">
            {corridor.risk_score}
          </span>
          <span className="text-[10px] font-medium opacity-90">/ 100</span>
        </div>
      </div>

      {/* Specific Route Advice */}
      <div className="mt-4 rounded-2xl border border-fog-200 bg-fog-50 p-4">
        <div className="flex items-center gap-1.5 text-[13px] font-semibold text-ink">
          <Sparkles className="h-4 w-4 text-[#17705B]" />
          What drivers should do
        </div>
        {advisory.loading ? (
          <div className="mt-2.5 space-y-2">
            <div className="skeleton h-3 w-full" />
            <div className="skeleton h-3 w-4/5" />
          </div>
        ) : advisory.error ? (
          <div className="mt-2 text-[13px] text-fog-700">
            Could not load advice.{" "}
            <button type="button" onClick={onRetryAdvisory} className="font-semibold underline">
              Retry
            </button>
          </div>
        ) : (
          <div className="mt-2 space-y-2 text-[13.5px] leading-relaxed text-fog-700">
            {paragraphs.map((line, i) => (
              <p key={i} className={i === 0 ? "font-medium text-ink" : ""}>
                {line}
              </p>
            ))}
          </div>
        )}
      </div>

      {/* 3 Stretches of this Highway */}
      {corridor.segments && corridor.segments.length > 0 && (
        <div className="mt-4">
          <div className="mb-2 flex items-center justify-between text-[12px] text-fog-500">
            <span className="font-semibold text-ink">Where is it worst on this road?</span>
            {corridor.peak_zone && (
              <span>
                Worst stretch: <strong className="text-ink">{corridor.peak_zone}</strong>
              </span>
            )}
          </div>
          <div className="grid grid-cols-3 gap-2.5">
            {corridor.segments.map((seg) => {
              const st = RISK[seg.risk_level];
              const isPeak = seg.label === corridor.peak_zone;
              return (
                <div
                  key={seg.zone}
                  className={`rounded-xl border p-2.5 shadow-sm ${
                    isPeak ? "border-fog-400 bg-fog-50" : "border-fog-200 bg-white"
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="truncate text-[12px] font-semibold text-ink">{seg.label}</span>
                    <span className="font-display text-[17px] font-bold tabular-nums" style={{ color: st.ink }}>
                      {seg.risk_score}
                    </span>
                  </div>
                  <div className="mt-0.5 text-[11px] text-fog-500">
                    See {formatVisibility(seg.visibility_m)}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Next 6 Hours Visual Timeline */}
      {frames.length > 1 && (
        <div className="mt-4 rounded-2xl bg-night p-4 text-white">
          <div className="mb-2 flex items-baseline justify-between text-[12px]">
            <span className="font-semibold text-white">Next 6 hours outlook</span>
            <span className="text-[#9DB0BD] tabular-nums">
              {activeFrame.timeIso === m.forecast_time_utc ? "Now " : ""}
              {formatIST(activeFrame.timeIso)} IST &middot; See {formatVisibility(activeFrame.visibilityM)}
            </span>
          </div>
          <ForecastStrip frames={frames} activeKey={activeKey} onSelect={setPickKey} />
        </div>
      )}

      {/* 3 Simple Trust Facts */}
      <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        <div className="rounded-xl border border-fog-200 bg-white p-3">
          <div className="flex items-center gap-1.5 text-[12px] font-semibold text-ink">
            <Thermometer className="h-3.5 w-3.5 text-[#D08A12]" />
            Air Trap
          </div>
          <div className="mt-1 text-[13px] font-bold text-ink">{signed(p.inversion_delta_c)}&deg;C</div>
          <div className="text-[11px] text-fog-500">
            {p.inversion_delta_c > 0.5 ? "Warm air holding cold mist down" : "Air mixing freely"}
          </div>
        </div>

        <div className="rounded-xl border border-fog-200 bg-white p-3">
          <div className="flex items-center gap-1.5 text-[12px] font-semibold text-ink">
            <CloudFog className="h-3.5 w-3.5 text-[#4F8FBF]" />
            Wind &amp; Moisture
          </div>
          <div className="mt-1 flex items-center gap-1.5 text-[13px] font-bold text-ink">
            <Navigation
              className="h-3 w-3"
              style={{ transform: `rotate(${(m.wind_direction_deg + 180) % 360}deg)` }}
            />
            {m.wind_speed_ms} m/s ({compass(m.wind_direction_deg)})
          </div>
          <div className="text-[11px] text-fog-500">
            {p.dew_point_depression_c < 2 ? "Air nearly saturated" : "Air not saturated yet"}
          </div>
        </div>

        <div className="rounded-xl border border-fog-200 bg-white p-3">
          <div className="flex items-center gap-1.5 text-[12px] font-semibold text-ink">
            <Flame className="h-3.5 w-3.5 text-[#E5572B]" />
            Fires &amp; Haze
          </div>
          <div className="mt-1 text-[13px] font-bold text-ink">
            {p.upwind_hotspots} upwind fires &middot; {m.pm25_ugm3 < 60 ? "Low" : m.pm25_ugm3 < 120 ? "Moderate" : "Heavy"} haze
          </div>
          <div className="text-[11px] text-fog-500">NASA satellite fire check</div>
        </div>
      </div>
    </Dialog>
  );
}
