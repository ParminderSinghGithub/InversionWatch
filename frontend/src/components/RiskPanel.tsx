import {
  Clock,
  CloudFog,
  Compass,
  Flame,
  Gauge,
  Sparkles,
  Thermometer,
  Wind,
} from "lucide-react";
import type { AdvisoryResponse, CorridorData, RiskLevel } from "../types";
import { ForecastChart } from "./ForecastChart";

interface RiskPanelProps {
  corridor: CorridorData | null;
  snapshotAgeMinutes: number;
  firmsStatus: string;
  advisory: AdvisoryResponse | null;
  advisoryLoading: boolean;
}

const BADGE_STYLE: Record<RiskLevel, string> = {
  LOW: "border-emerald-500/40 bg-emerald-500/15 text-emerald-300",
  MODERATE: "border-amber-500/40 bg-amber-500/15 text-amber-300",
  HIGH: "border-orange-500/40 bg-orange-500/15 text-orange-300",
  CRITICAL: "border-red-500/40 bg-red-500/15 text-red-300",
};

function compassLabel(deg: number): string {
  const dirs = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  return dirs[Math.round(deg / 45) % 8];
}

function ScoreBar({ value, color }: { value: number; color: string }) {
  return (
    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800/90">
      <div
        className={`h-full rounded-full transition-all duration-500 ${color}`}
        style={{ width: `${Math.min(100, Math.max(0, value))}%` }}
      />
    </div>
  );
}

export function RiskPanel({
  corridor,
  snapshotAgeMinutes,
  firmsStatus,
  advisory,
  advisoryLoading,
}: RiskPanelProps) {
  if (!corridor) {
    return (
      <div className="flex h-full items-center justify-center rounded-2xl border border-slate-800/80 bg-slate-900/60 p-6 text-sm text-slate-400 backdrop-blur">
        Loading corridor telemetry...
      </div>
    );
  }

  const { physics: p, meteorology: m } = corridor;

  // Weighted contributions matching backend formula (35% inv, 35% fog, 20% smoke, 10% pm25)
  const wInv = Math.round(0.35 * p.inversion_score * 10) / 10;
  const wFog = Math.round(0.35 * p.superfog_score * 10) / 10;
  const wSmoke = Math.round(0.2 * p.upwind_smoke_score * 10) / 10;
  const wPm = Math.round(0.1 * p.pm25_score * 10) / 10;

  return (
    <div className="flex h-full flex-col gap-2.5 overflow-y-auto pr-1">
      {/* Header & Score Summary */}
      <div className="rounded-2xl border border-slate-800/80 bg-slate-900/75 p-4 backdrop-blur-md">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-sky-400">
              <span>{corridor.highway}</span>
              <span className="text-slate-600">•</span>
              <span>{corridor.length_km} km</span>
            </div>
            <h2 className="mt-0.5 text-lg font-bold tracking-tight text-white">
              {corridor.name}
            </h2>
            <p className="text-[11px] text-slate-400">
              {corridor.start_label} → {corridor.end_label} · Peak Window{" "}
              {m.forecast_time_utc.slice(11, 16)} UTC
            </p>
          </div>

          <div className="text-right">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold ${
                BADGE_STYLE[corridor.risk_level]
              }`}
            >
              <Gauge className="h-3.5 w-3.5" />
              {corridor.risk_level} · {corridor.risk_score}
            </span>
            <div className="mt-1.5 flex items-center justify-end gap-1 text-[11px] text-slate-400">
              <Clock className="h-3 w-3" />
              {corridor.stale || firmsStatus !== "live" ? (
                <span className="text-amber-300">
                  S3 Backup ({snapshotAgeMinutes}m old)
                </span>
              ) : (
                <span className="text-emerald-400">
                  Live ({snapshotAgeMinutes}m ago)
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Score Attribution Breakdown Bar */}
        <div className="mt-3">
          <div className="mb-1 flex items-center justify-between text-[10px] text-slate-400">
            <span>Risk Attribution ({corridor.risk_score}/100)</span>
            <span>
              Hysteresis: <strong className="text-slate-200">{corridor.previous_level}</strong> →{" "}
              <strong className="text-slate-200">{corridor.risk_level}</strong>
            </span>
          </div>
          <div className="flex h-2 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className="bg-amber-400 transition-all duration-500"
              style={{ width: `${wInv}%` }}
              title={`Inversion: +${wInv}`}
            />
            <div
              className="bg-sky-400 transition-all duration-500"
              style={{ width: `${wFog}%` }}
              title={`Super-Fog: +${wFog}`}
            />
            <div
              className="bg-orange-400 transition-all duration-500"
              style={{ width: `${wSmoke}%` }}
              title={`Upwind Fires: +${wSmoke}`}
            />
            <div
              className="bg-purple-400 transition-all duration-500"
              style={{ width: `${wPm}%` }}
              title={`PM2.5: +${wPm}`}
            />
          </div>
        </div>
      </div>

      {/* 4 Core Physics Cards */}
      <div className="grid grid-cols-2 gap-2.5">
        <div className="rounded-xl border border-slate-800/80 bg-slate-900/75 p-3 backdrop-blur">
          <div className="flex items-center justify-between text-xs">
            <span className="flex items-center gap-1.5 font-medium text-slate-200">
              <Thermometer className="h-3.5 w-3.5 text-amber-400" />
              Trap Lid (ΔT)
            </span>
            <span className="font-mono font-bold text-amber-300">
              {p.inversion_delta_c >= 0 ? "+" : ""}
              {p.inversion_delta_c}°C
            </span>
          </div>
          <div className="mt-1 text-[11px] text-slate-400">
            80m: {m.temp_80m_c}°C · 2m: {m.temp_2m_c}°C
          </div>
          <ScoreBar value={p.inversion_score} color="bg-amber-400" />
        </div>

        <div className="rounded-xl border border-slate-800/80 bg-slate-900/75 p-3 backdrop-blur">
          <div className="flex items-center justify-between text-xs">
            <span className="flex items-center gap-1.5 font-medium text-slate-200">
              <CloudFog className="h-3.5 w-3.5 text-sky-400" />
              Super-Fog (T−Td)
            </span>
            <span className="font-mono font-bold text-sky-300">
              {p.dew_point_depression_c}°C
            </span>
          </div>
          <div className="mt-1 text-[11px] text-slate-400">
            Vis: {(m.visibility_m / 1000).toFixed(1)} km · {m.wind_speed_ms} m/s
          </div>
          <ScoreBar value={p.superfog_score} color="bg-sky-400" />
        </div>

        <div className="rounded-xl border border-slate-800/80 bg-slate-900/75 p-3 backdrop-blur">
          <div className="flex items-center justify-between text-xs">
            <span className="flex items-center gap-1.5 font-medium text-slate-200">
              <Flame className="h-3.5 w-3.5 text-orange-400" />
              Upwind Fires
            </span>
            <span className="font-mono font-bold text-orange-300">
              {p.upwind_hotspots} / {p.nearby_hotspots}
            </span>
          </div>
          <div className="mt-1 flex items-center justify-between text-[11px] text-slate-400">
            <span>FRP: {p.weighted_frp_mw} MW</span>
            <span className="flex items-center gap-1 text-slate-300">
              <Compass
                className="h-3 w-3 text-orange-300"
                style={{ transform: `rotate(${m.wind_direction_deg}deg)` }}
              />
              {compassLabel(m.wind_direction_deg)} ({m.wind_direction_deg}°)
            </span>
          </div>
          <ScoreBar value={p.upwind_smoke_score} color="bg-orange-400" />
        </div>

        <div className="rounded-xl border border-slate-800/80 bg-slate-900/75 p-3 backdrop-blur">
          <div className="flex items-center justify-between text-xs">
            <span className="flex items-center gap-1.5 font-medium text-slate-200">
              <Wind className="h-3.5 w-3.5 text-purple-400" />
              Trapped PM2.5
            </span>
            <span className="font-mono font-bold text-purple-300">
              {m.pm25_ugm3} µg/m³
            </span>
          </div>
          <div className="mt-1 text-[11px] text-slate-400">
            Dew Pt: {m.dew_point_2m_c}°C · {corridor.alert_triggered ? "Alert Sent" : "Cooldown OK"}
          </div>
          <ScoreBar value={p.pm25_score} color="bg-purple-400" />
        </div>
      </div>

      {/* 6-Hour Forward Forecast Trend */}
      {m.forecast_6h && <ForecastChart points={m.forecast_6h} />}

      {/* Grounded Route Advisory */}
      <div className="rounded-xl border border-slate-800/80 bg-slate-900/75 p-3.5 backdrop-blur">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
            <Sparkles className="h-3.5 w-3.5" />
            Route Safety Brief
          </div>
          <span className="text-[10px] text-slate-500">
            {advisory?.model === "apac.amazon.nova-micro-v1:0"
              ? "Amazon Bedrock · Nova Micro"
              : "Physics-Grounded Advisor"}
          </span>
        </div>

        <p className="mt-2 text-xs leading-relaxed text-slate-200">
          {advisoryLoading && (!advisory || advisory.corridor_id !== corridor.id)
            ? "Generating route safety brief..."
            : advisory?.advisory || "Telemetry synced."}
        </p>
      </div>
    </div>
  );
}
