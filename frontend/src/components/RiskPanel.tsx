import {
  AlertTriangle,
  Clock,
  CloudFog,
  Flame,
  Gauge,
  Sparkles,
  Thermometer,
  Wind,
} from "lucide-react";
import type { AdvisoryResponse, CorridorData, RiskLevel } from "../types";

interface RiskPanelProps {
  corridor: CorridorData | null;
  snapshotAgeMinutes: number;
  firmsStatus: string;
  advisory: AdvisoryResponse | null;
  advisoryLoading: boolean;
  onGenerateAdvisory: () => void;
}

const BADGE_STYLE: Record<RiskLevel, string> = {
  LOW: "border-emerald-500/40 bg-emerald-500/15 text-emerald-300",
  MODERATE: "border-amber-500/40 bg-amber-500/15 text-amber-300",
  HIGH: "border-orange-500/40 bg-orange-500/15 text-orange-300",
  CRITICAL: "border-red-500/40 bg-red-500/15 text-red-300",
};

function ScoreBar({ value, color }: { value: number; color: string }) {
  return (
    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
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
  onGenerateAdvisory,
}: RiskPanelProps) {
  if (!corridor) {
    return (
      <div className="flex h-full items-center justify-center rounded-xl border border-slate-800 bg-slate-900/70 p-6 text-sm text-slate-400">
        Loading corridor telemetry...
      </div>
    );
  }

  const { physics: p, meteorology: m } = corridor;

  return (
    <div className="flex h-full flex-col gap-3 overflow-y-auto pr-1">
      {/* Header Summary Card */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="text-xs font-medium uppercase tracking-wider text-sky-400">
              {corridor.highway} · {corridor.length_km} km
            </div>
            <h2 className="mt-0.5 text-lg font-bold text-white">
              {corridor.name}
            </h2>
            <p className="text-xs text-slate-400">
              {corridor.start_label} → {corridor.end_label} · Forecast Window:{" "}
              {m.forecast_time_utc.replace("T", " ")} UTC
            </p>
          </div>
          <div className="text-right">
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-bold ${
                BADGE_STYLE[corridor.risk_level]
              }`}
            >
              <Gauge className="h-3.5 w-3.5" />
              {corridor.risk_level} · {corridor.risk_score}/100
            </span>
            <div className="mt-1.5 flex items-center justify-end gap-1.5 text-[11px] text-slate-400">
              <Clock className="h-3 w-3" />
              {corridor.stale || firmsStatus !== "live" ? (
                <span className="text-amber-300">
                  S3 Fallback ({snapshotAgeMinutes}m old)
                </span>
              ) : (
                <span className="text-emerald-400">
                  Live ({snapshotAgeMinutes}m ago)
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="mt-3 flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-1.5 text-xs text-slate-400">
          <span>
            Hysteresis State:{" "}
            <strong className="text-slate-200">{corridor.previous_level}</strong> →{" "}
            <strong className="text-slate-200">{corridor.risk_level}</strong>
          </span>
          <span>
            Alert:{" "}
            <strong
              className={
                corridor.alert_triggered ? "text-red-400" : "text-slate-300"
              }
            >
              {corridor.alert_triggered ? "SNS DISPATCHED" : "Armed (Cooldown OK)"}
            </strong>
          </span>
        </div>
      </div>

      {/* 4 Core Physics Cards */}
      <div className="grid grid-cols-2 gap-2.5">
        <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-3">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span className="flex items-center gap-1.5 font-medium text-slate-200">
              <Thermometer className="h-3.5 w-3.5 text-amber-400" />
              Inversion (T80m−T2m)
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

        <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-3">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span className="flex items-center gap-1.5 font-medium text-slate-200">
              <CloudFog className="h-3.5 w-3.5 text-sky-400" />
              Super-Fog (T−Td)
            </span>
            <span className="font-mono font-bold text-sky-300">
              {p.dew_point_depression_c}°C
            </span>
          </div>
          <div className="mt-1 text-[11px] text-slate-400">
            Vis: {m.visibility_m}m · Wind: {m.wind_speed_ms} m/s
          </div>
          <ScoreBar value={p.superfog_score} color="bg-sky-400" />
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-3">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span className="flex items-center gap-1.5 font-medium text-slate-200">
              <Flame className="h-3.5 w-3.5 text-orange-400" />
              Upwind FIRMS
            </span>
            <span className="font-mono font-bold text-orange-300">
              {p.upwind_hotspots} / {p.nearby_hotspots}
            </span>
          </div>
          <div className="mt-1 text-[11px] text-slate-400">
            Weighted FRP: {p.weighted_frp_mw} MW
            {p.freshest_hotspot_age_h !== null
              ? ` · ${p.freshest_hotspot_age_h}h`
              : ""}
          </div>
          <ScoreBar value={p.upwind_smoke_score} color="bg-orange-400" />
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-3">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span className="flex items-center gap-1.5 font-medium text-slate-200">
              <Wind className="h-3.5 w-3.5 text-purple-400" />
              Trapped PM2.5
            </span>
            <span className="font-mono font-bold text-purple-300">
              {m.pm25_ugm3} µg/m³
            </span>
          </div>
          <div className="mt-1 text-[11px] text-slate-400">
            Wind Dir: {m.wind_direction_deg}° · Dew: {m.dew_point_2m_c}°C
          </div>
          <ScoreBar value={p.pm25_score} color="bg-purple-400" />
        </div>
      </div>

      {/* Grounded AI Route Advisory */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-emerald-400">
            <Sparkles className="h-3.5 w-3.5" />
            Grounded Route Advisory
          </div>
          <button
            onClick={onGenerateAdvisory}
            disabled={advisoryLoading}
            className="rounded-lg border border-sky-500/40 bg-sky-500/15 px-2.5 py-1 text-xs font-medium text-sky-300 transition hover:bg-sky-500/25 disabled:opacity-50"
          >
            {advisoryLoading ? "Generating..." : "Refresh Advisory"}
          </button>
        </div>

        {advisory && advisory.corridor_id === corridor.id ? (
          <div className="mt-2.5 space-y-2">
            <p className="text-sm leading-relaxed text-slate-200">
              {advisory.advisory}
            </p>
            <div className="flex items-center justify-between text-[11px] text-slate-500">
              <span>Engine: {advisory.model}</span>
              <span>{advisory.cached ? "DynamoDB Cached" : "Freshly Generated"}</span>
            </div>
          </div>
        ) : (
          <div className="mt-2.5 flex items-center gap-2 text-xs text-slate-400">
            <AlertTriangle className="h-3.5 w-3.5 text-slate-500" />
            {advisoryLoading
              ? "Querying Amazon Bedrock / Physics Advisor..."
              : "Click Refresh Advisory to generate a grounded safety brief."}
          </div>
        )}
      </div>
    </div>
  );
}
