import { useMemo, useState } from "react";
import { BellRing, Database, Flame, Navigation, ShieldAlert, Thermometer, Wind, CloudFog, TrendingDown, TrendingUp } from "lucide-react";
import type { CorridorData } from "../types";
import {
  FACTOR,
  RISK,
  compass,
  formatIST,
  formatVisibility,
  signed,
  trendOf,
  visibilityClass,
} from "../lib/risk";
import { Advisory, type AdvisoryState } from "./Advisory";
import { AtmosphereColumn, type AirFrame } from "./AtmosphereColumn";
import { ForecastStrip } from "./ForecastStrip";

interface RiskPanelProps {
  corridor: CorridorData | null;
  loading: boolean;
  loadError: string;
  snapshotAgeMinutes: number;
  firmsStatus: string;
  advisory: AdvisoryState;
  onRetryAdvisory: () => void;
  onRetryLoad: () => void;
}

function verdictTitle(level: CorridorData["risk_level"]): string {
  if (level === "LOW") return "Safe to drive";
  if (level === "MODERATE") return "Drive with caution";
  if (level === "HIGH") return "Heavy fog danger";
  return "Severe — avoid travel";
}

function caption(f: AirFrame): string {
  if (f.deltaC > 0 && f.dewDepC < 2 && f.visibilityM < 1000)
    return "Warm air is trapping wet fog right on the road.";
  if (f.deltaC > 0 && f.dewDepC < 2) return "Air is very wet and trapped — thick fog can form fast.";
  if (f.deltaC >= 1.5) return "Warm air above is trapping cold air and smoke near the ground.";
  if (f.deltaC > 0) return "Slight air trapping, but fog is not locked in yet.";
  return "Air can rise freely here, so fog clears faster.";
}

interface FactorRowProps {
  color: string;
  icon: React.ReactNode;
  title: string;
  weight: number;
  value: string;
  detail: React.ReactNode;
  score: number;
}

function FactorRow({ color, icon, title, weight, value, detail, score }: FactorRowProps) {
  const pts = (weight / 100) * score;
  return (
    <li className="py-3.5 first:pt-0 last:pb-0">
      <div className="flex items-baseline justify-between gap-3">
        <span className="flex items-center gap-2 text-[14px] font-semibold">
          <span style={{ color }}>{icon}</span>
          {title}
          <span className="text-[12px] font-normal text-fog-500">{weight}% of score</span>
        </span>
        <span className="font-display text-[22px] font-semibold leading-none tabular-nums">{value}</span>
      </div>
      <div className="mt-1 text-[12px] text-fog-500">{detail}</div>
      <div className="mt-2 flex items-center gap-3">
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-fog-100" role="img" aria-label={`${title} sub-score ${Math.round(score)} out of 100`}>
          <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${Math.min(100, Math.max(0, score))}%`, background: color }} />
        </div>
        <span className="w-[66px] whitespace-nowrap text-right text-[12px] font-medium tabular-nums text-fog-700">
          +{pts.toFixed(1)} pts
        </span>
      </div>
    </li>
  );
}

export function RiskPanel({
  corridor,
  loading,
  loadError,
  snapshotAgeMinutes,
  firmsStatus,
  advisory,
  onRetryAdvisory,
  onRetryLoad,
}: RiskPanelProps) {
  const [pick, setPick] = useState<{ id: string; key: string } | null>(null);

  const frames = useMemo<AirFrame[]>(() => {
    if (!corridor) return [];
    const m = corridor.meteorology;
    const pts = m.forecast_6h ?? [];
    if (pts.length > 0) {
      return [...pts]
        .sort((a, b) => a.time_utc.localeCompare(b.time_utc))
        .map<AirFrame>((p) => {
          const isPeak = p.time_utc === m.forecast_time_utc;
          return {
            key: p.time_utc,
            label: isPeak ? "Peak" : formatIST(p.time_utc),
            timeIso: p.time_utc,
            deltaC: p.inversion_delta_c,
            dewDepC: p.dew_depression_c,
            visibilityM: p.visibility_m,
            pm25: p.pm25_ugm3,
            temp2mC: isPeak ? m.temp_2m_c : undefined,
            temp80mC: isPeak ? m.temp_80m_c : undefined,
          };
        });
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
        temp2mC: m.temp_2m_c,
        temp80mC: m.temp_80m_c,
      },
    ];
  }, [corridor]);

  if (!corridor) {
    return (
      <div className="p-5">
        {loadError && !loading ? (
          <div role="alert" className="rounded-2xl border border-[#BE1745]/25 bg-[#F8DCE4] p-5">
            <ShieldAlert className="h-5 w-5 text-[#9B0F36]" />
            <h2 className="mt-3 font-display text-[26px] font-semibold leading-none">Can&rsquo;t reach the InversionWatch API</h2>
            <p className="mt-2 text-[13px] text-[#6F0D2A]">{loadError}</p>
            <button
              type="button"
              onClick={onRetryLoad}
              className="mt-4 rounded-lg bg-ink px-3.5 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-fog-700"
            >
              Try again
            </button>
          </div>
        ) : (
          <div aria-busy="true" aria-label="Loading highway readings" className="space-y-4">
            <div className="skeleton h-4 w-24" />
            <div className="skeleton h-9 w-3/4" />
            <div className="skeleton h-24 w-full" />
            <div className="skeleton h-[340px] w-full" />
            <div className="skeleton h-40 w-full" />
          </div>
        )}
      </div>
    );
  }

  const p = corridor.physics;
  const m = corridor.meteorology;
  const tone = RISK[corridor.risk_level];
  const trend = trendOf(corridor.previous_level, corridor.risk_level);
  const fallback = corridor.stale || firmsStatus !== "live";

  const defaultKey = m.forecast_time_utc;
  const activeKey =
    pick && pick.id === corridor.id && frames.some((f) => f.key === pick.key)
      ? pick.key
      : frames.some((f) => f.key === defaultKey)
        ? defaultKey
        : frames[0]?.key ?? "";
  const frame = frames.find((f) => f.key === activeKey) ?? frames[0];
  const visCls = visibilityClass(frame.visibilityM);

  const pts = {
    inversion: (FACTOR.inversion.weight / 100) * p.inversion_score,
    fog: (FACTOR.fog.weight / 100) * p.superfog_score,
    smoke: (FACTOR.smoke.weight / 100) * p.upwind_smoke_score,
    pm25: (FACTOR.pm25.weight / 100) * p.pm25_score,
  };

  const changeText =
    trend === "up"
      ? `Up from ${RISK[corridor.previous_level].label}`
      : trend === "down"
        ? `Down from ${RISK[corridor.previous_level].label}`
        : `Holding at ${tone.label}`;

  return (
    <div className="space-y-6 p-5">
      {/* Identity */}
      <header>
        <div className="flex items-center gap-2 text-[13px] text-fog-500">
          <span className="rounded-md border border-fog-300 px-1.5 py-px font-display text-[16px] font-semibold text-ink">
            {corridor.highway}
          </span>
          <span>{corridor.length_km} km</span>
        </div>
        <h2 className="mt-2 font-display text-[38px] font-semibold leading-none">{corridor.name}</h2>
        <p className="mt-1.5 text-[13px] text-fog-500">
          {corridor.start_label} to {corridor.end_label}
        </p>
        <div className="mt-3">
          {fallback ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FBF0D6] px-2.5 py-1 text-[12px] font-medium text-[#6B4300]">
              <Database className="h-3.5 w-3.5" />
              Fallback snapshot from S3, {snapshotAgeMinutes} min old
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E6F4EF] px-2.5 py-1 text-[12px] font-medium text-[#124F41]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#2E9E83]" />
              Live data, {snapshotAgeMinutes} min old
            </span>
          )}
        </div>
      </header>

      {/* Score */}
      <section aria-label="Risk score">
        <div className="flex items-center gap-4">
          <div
            className="flex h-[92px] w-[104px] shrink-0 flex-col items-center justify-center rounded-xl"
            style={{
              background: tone.fill,
              color: tone.on,
              boxShadow: `inset 0 0 0 4px ${tone.fill}, inset 0 0 0 6px ${tone.on}CC`,
            }}
          >
            <span className="font-display text-[60px] font-bold leading-[0.9] tabular-nums">{corridor.risk_score}</span>
            <span className="mt-1 text-[11px] opacity-85">out of 100</span>
          </div>
          <div className="min-w-0">
            <div className="font-display text-[32px] font-semibold leading-none" style={{ color: tone.ink }}>
              {verdictTitle(corridor.risk_level)}
            </div>
            <div className="mt-1.5 text-[14px] font-semibold text-ink">
              You can see: <span style={{ color: visCls.color === "#5CC2A5" ? "#17705B" : "#A63410" }}>{formatVisibility(m.visibility_m)}</span> ahead
            </div>
            <div className="mt-0.5 flex items-center gap-1.5 text-[12px] text-fog-500">
              {trend === "up" && <TrendingUp className="h-3.5 w-3.5" style={{ color: tone.ink }} />}
              {trend === "down" && <TrendingDown className="h-3.5 w-3.5" style={{ color: tone.ink }} />}
              {changeText}
            </div>
            {corridor.alert_triggered && (
              <div className="mt-1.5 inline-flex items-center gap-1.5 text-[12px] font-medium text-fog-700">
                <BellRing className="h-3.5 w-3.5" style={{ color: "#B7791A" }} />
                Alert email sent
              </div>
            )}
          </div>
        </div>

        <div className="mt-4 flex h-2.5 overflow-hidden rounded-full bg-fog-100" role="img" aria-label="Where the score comes from">
          <div style={{ width: `${pts.inversion}%`, background: FACTOR.inversion.color }} className="transition-[width] duration-500" />
          <div style={{ width: `${pts.fog}%`, background: FACTOR.fog.color }} className="transition-[width] duration-500" />
          <div style={{ width: `${pts.smoke}%`, background: FACTOR.smoke.color }} className="transition-[width] duration-500" />
          <div style={{ width: `${pts.pm25}%`, background: FACTOR.pm25.color }} className="transition-[width] duration-500" />
        </div>
        <p className="mt-1.5 text-[12px] text-fog-500">Each colour is one ingredient&rsquo;s share of the 100 points.</p>

        {corridor.segments && corridor.segments.length > 0 && (
          <div className="mt-4">
            <div className="mb-1.5 flex items-center justify-between text-[12px] text-fog-500">
              <span>Route zones (Start &middot; Mid &middot; End)</span>
              {corridor.peak_zone && (
                <span>
                  Worst pocket: <strong className="text-ink">{corridor.peak_zone}</strong>
                </span>
              )}
            </div>
            <div className="grid grid-cols-3 gap-2">
              {corridor.segments.map((seg) => {
                const st = RISK[seg.risk_level];
                const isPeak = seg.label === corridor.peak_zone;
                return (
                  <div
                    key={seg.zone}
                    className={`rounded-xl border p-2.5 text-[12px] ${
                      isPeak ? "border-fog-400 bg-fog-50" : "border-fog-200 bg-white"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="truncate font-semibold text-ink">{seg.label}</span>
                      <span className="font-display text-[17px] font-bold tabular-nums" style={{ color: st.ink }}>
                        {seg.risk_score}
                      </span>
                    </div>
                    <div className="mt-0.5 text-[11px] text-fog-500">
                      Vis {formatVisibility(seg.visibility_m)} &middot; {signed(seg.inversion_delta_c)}&deg;C
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* Air column */}
      <section aria-labelledby="air-title" className="rounded-2xl bg-night p-4 text-white">
        <div className="flex items-baseline justify-between gap-3">
          <h3 id="air-title" className="font-display text-[24px] font-semibold leading-none">
            Air above the road
          </h3>
          <span className="text-[12px] text-[#9DB0BD] tabular-nums">
            {frame.timeIso === m.forecast_time_utc ? "Peak risk at " : "Forecast for "}
            {formatIST(frame.timeIso)} IST
          </span>
        </div>
        <p className="mt-1.5 min-h-[38px] text-[13px] leading-snug text-[#C3D0D9]" aria-live="polite">
          {caption(frame)}
        </p>

        <div className="mt-3">
          <AtmosphereColumn
            frame={frame}
            windSpeedMs={m.wind_speed_ms}
            smokeScore={p.upwind_smoke_score}
            upwindHotspots={p.upwind_hotspots}
          />
        </div>

        <dl className="mt-3 grid grid-cols-4 gap-2 border-y border-white/10 py-3 text-center">
          {[
            ["Air trap", `${signed(frame.deltaC)}\u00b0C`, "#F3B63F"],
            ["Wetness", `${frame.dewDepC}\u00b0C`, frame.dewDepC < 2 ? "#9CC4DE" : "#E9F0F4"],
            ["Can see", formatVisibility(frame.visibilityM), visCls.color],
            ["Smoke", `${Math.round(frame.pm25)}`, "#E9F0F4"],
          ].map(([label, value, color]) => (
            <div key={label}>
              <dt className="text-[11px] text-[#9DB0BD]">{label}</dt>
              <dd className="font-display text-[24px] font-semibold leading-tight tabular-nums" style={{ color }}>
                {value}
              </dd>
            </div>
          ))}
        </dl>
        <p className="mt-2 text-[12px] font-medium" style={{ color: visCls.color }}>
          {visCls.label}
        </p>

        {frames.length > 1 && (
          <div className="mt-3">
            <h4 className="mb-1 text-[12px] font-semibold text-[#C3D0D9]">Next 6 hours. Pick an hour.</h4>
            <ForecastStrip frames={frames} activeKey={activeKey} onSelect={(key) => setPick({ id: corridor.id, key })} />
          </div>
        )}
      </section>

      {/* Why this score */}
      <section aria-labelledby="why-title">
        <h3 id="why-title" className="font-display text-[24px] font-semibold leading-none">
          Why this score
        </h3>
        <ul className="mt-4 divide-y divide-fog-200">
          <FactorRow
            color={FACTOR.inversion.color}
            icon={<Thermometer className="h-4 w-4" />}
            title={FACTOR.inversion.label}
            weight={FACTOR.inversion.weight}
            value={`${signed(p.inversion_delta_c)}\u00b0C`}
            detail={`Air higher up is ${m.temp_80m_c}\u00b0C vs ${m.temp_2m_c}\u00b0C on road`}
            score={p.inversion_score}
          />
          <FactorRow
            color={FACTOR.fog.color}
            icon={<CloudFog className="h-4 w-4" />}
            title={FACTOR.fog.label}
            weight={FACTOR.fog.weight}
            value={formatVisibility(m.visibility_m)}
            detail={`Air wetness gap ${p.dew_point_depression_c}\u00b0C · calm wind ${m.wind_speed_ms} m/s`}
            score={p.superfog_score}
          />
          <FactorRow
            color={FACTOR.smoke.color}
            icon={<Flame className="h-4 w-4" />}
            title={FACTOR.smoke.label}
            weight={FACTOR.smoke.weight}
            value={`${p.upwind_hotspots} / ${p.nearby_hotspots}`}
            detail={
              <span className="flex flex-col gap-0.5">
                <span>
                  fires blowing toward road
                  {p.freshest_hotspot_age_h != null ? ` (${Math.round(p.freshest_hotspot_age_h)} h ago)` : ""}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Navigation
                    className="h-3 w-3"
                    aria-hidden="true"
                    style={{ transform: `rotate(${(m.wind_direction_deg + 180) % 360}deg)` }}
                  />
                  Wind blowing from {compass(m.wind_direction_deg)}
                </span>
              </span>
            }
            score={p.upwind_smoke_score}
          />
          <FactorRow
            color={FACTOR.pm25.color}
            icon={<Wind className="h-4 w-4" />}
            title={FACTOR.pm25.label}
            weight={FACTOR.pm25.weight}
            value={`${Math.round(m.pm25_ugm3)}`}
            detail={`Trapped smoke particles near road (wind ${m.wind_speed_ms} m/s)`}
            score={p.pm25_score}
          />
        </ul>
      </section>

      <Advisory state={advisory} onRetry={onRetryAdvisory} />
    </div>
  );
}
