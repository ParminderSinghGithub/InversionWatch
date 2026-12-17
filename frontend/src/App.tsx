import { useCallback, useEffect, useState } from "react";
import { BellRing, CloudLightning, RefreshCw, ShieldAlert } from "lucide-react";
import { fetchAdvisory, fetchCorridors, refreshCorridors } from "./api";
import { AlertModal } from "./components/AlertModal";
import { MapView } from "./components/MapView";
import { RiskPanel } from "./components/RiskPanel";
import type { AdvisoryResponse, CorridorsSnapshot, RiskLevel } from "./types";

const PILL_DOT: Record<RiskLevel, string> = {
  LOW: "bg-emerald-400",
  MODERATE: "bg-amber-400",
  HIGH: "bg-orange-400",
  CRITICAL: "bg-red-500",
};

export default function App() {
  const [snapshot, setSnapshot] = useState<CorridorsSnapshot | null>(null);
  const [selectedId, setSelectedId] = useState<string>("delhi-agra");
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string>("");
  const [advisory, setAdvisory] = useState<AdvisoryResponse | null>(null);
  const [advisoryLoading, setAdvisoryLoading] = useState<boolean>(false);
  const [alertOpen, setAlertOpen] = useState<boolean>(false);

  const loadSnapshot = useCallback(async () => {
    setError("");
    try {
      const data = await fetchCorridors();
      setSnapshot(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load telemetry");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSnapshot();
  }, [loadSnapshot]);

  const loadAdvisory = useCallback(async (corridorId: string) => {
    setAdvisoryLoading(true);
    try {
      const res = await fetchAdvisory(corridorId);
      setAdvisory(res);
    } catch {
      // Keep UI usable even if advisory request fails transiently
    } finally {
      setAdvisoryLoading(false);
    }
  }, []);

  useEffect(() => {
    if (snapshot && selectedId) {
      loadAdvisory(selectedId);
    }
  }, [snapshot, selectedId, loadAdvisory]);

  async function handleRefresh() {
    setRefreshing(true);
    setError("");
    try {
      const data = await refreshCorridors();
      setSnapshot(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Refresh failed");
    } finally {
      setRefreshing(false);
    }
  }

  const corridors = snapshot?.corridors ?? [];
  const selectedCorridor =
    corridors.find((c) => c.id === selectedId) ?? corridors[0] ?? null;

  return (
    <div className="flex h-screen flex-col bg-slate-950 text-slate-100">
      {/* Top Command Bar */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 bg-slate-950/95 px-4 py-2.5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/15 text-amber-400">
            <CloudLightning className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-sm font-bold tracking-tight text-white">
              InversionWatch
            </h1>
            <p className="text-[11px] text-slate-400">
              NASA FIRMS + Open-Meteo Super-Fog Early Warning
            </p>
          </div>
        </div>

        {/* 3 One-Click Corridor Presets */}
        <div className="flex flex-wrap items-center gap-1.5">
          {corridors.map((c) => {
            const active = c.id === selectedId;
            return (
              <button
                key={c.id}
                onClick={() => setSelectedId(c.id)}
                className={`flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                  active
                    ? "border-sky-500 bg-sky-500/15 text-white"
                    : "border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-700"
                }`}
              >
                <span className={`h-2 w-2 rounded-full ${PILL_DOT[c.risk_level]}`} />
                <span>{c.name}</span>
                <span className="font-mono text-[11px] text-slate-400">
                  {c.risk_score}
                </span>
              </button>
            );
          })}
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2">
          <button
            onClick={handleRefresh}
            disabled={refreshing || loading}
            className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-slate-800 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
            {refreshing ? "Ingesting..." : "Live Refresh"}
          </button>
          <button
            onClick={() => setAlertOpen(true)}
            className="flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-bold text-slate-950 transition hover:bg-amber-400"
          >
            <BellRing className="h-3.5 w-3.5" />
            Subscribe Alerts
          </button>
        </div>
      </header>

      {error && (
        <div className="flex items-center gap-2 border-b border-red-500/30 bg-red-500/10 px-4 py-2 text-xs text-red-300">
          <ShieldAlert className="h-4 w-4" />
          <span>{error}</span>
        </div>
      )}

      {/* Main 1-Screen Split */}
      <main className="grid min-h-0 flex-1 grid-cols-1 gap-3 p-3 lg:grid-cols-12">
        <section className="min-h-[340px] lg:col-span-7">
          <MapView
            corridors={corridors}
            hotspots={snapshot?.hotspots ?? []}
            selectedId={selectedId}
            onSelectCorridor={setSelectedId}
          />
        </section>
        <section className="min-h-0 lg:col-span-5">
          <RiskPanel
            corridor={selectedCorridor}
            snapshotAgeMinutes={snapshot?.snapshot_age_minutes ?? 0}
            firmsStatus={snapshot?.firms_meta?.status ?? "live"}
            advisory={advisory}
            advisoryLoading={advisoryLoading}
            onGenerateAdvisory={() => selectedCorridor && loadAdvisory(selectedCorridor.id)}
          />
        </section>
      </main>

      <AlertModal open={alertOpen} onClose={() => setAlertOpen(false)} />
    </div>
  );
}
