import { useCallback, useEffect, useState } from "react";
import { BellRing, RefreshCw, ShieldAlert } from "lucide-react";
import { fetchAdvisory, fetchCorridors, refreshCorridors } from "./api";
import { AlertModal } from "./components/AlertModal";
import { Logo } from "./components/Logo";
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
      // Keep panel usable if advisory call fails transiently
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
    <div className="flex h-screen flex-col overflow-hidden bg-[#060913] text-slate-100">
      {/* Top Bar */}
      <header className="flex items-center justify-between gap-4 border-b border-slate-800/80 bg-slate-950/90 px-4 py-2.5 backdrop-blur">
        <Logo />

        <div className="flex items-center gap-2">
          <button
            onClick={handleRefresh}
            disabled={refreshing || loading}
            className="flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900/90 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-slate-700 hover:bg-slate-800 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
            {refreshing ? "Syncing..." : "Sync Live"}
          </button>
          <button
            onClick={() => setAlertOpen(true)}
            className="flex items-center gap-1.5 rounded-xl bg-amber-500 px-3.5 py-1.5 text-xs font-bold text-slate-950 shadow-sm shadow-amber-500/20 transition hover:bg-amber-400"
          >
            <BellRing className="h-3.5 w-3.5" />
            Alerts
          </button>
        </div>
      </header>

      {/* Equal-Weight 7-Corridor Selector Strip */}
      <nav className="flex items-center gap-1.5 overflow-x-auto border-b border-slate-800/70 bg-slate-950/60 px-4 py-2">
        {corridors.map((c) => {
          const active = c.id === selectedId;
          return (
            <button
              key={c.id}
              onClick={() => setSelectedId(c.id)}
              className={`flex shrink-0 items-center gap-2 rounded-xl border px-3 py-1.5 text-xs transition ${
                active
                  ? "border-sky-500/70 bg-sky-500/15 text-white shadow-[0_0_12px_rgba(56,189,248,0.12)]"
                  : "border-slate-800/80 bg-slate-900/60 text-slate-300 hover:border-slate-700 hover:text-white"
              }`}
            >
              <span className={`h-2 w-2 rounded-full ${PILL_DOT[c.risk_level]}`} />
              <span className="font-semibold">{c.name}</span>
              <span className="text-[10px] text-slate-400">{c.highway}</span>
              <span className="font-mono text-[11px] font-bold text-slate-200">
                {c.risk_score}
              </span>
            </button>
          );
        })}
      </nav>

      {error && (
        <div className="flex items-center gap-2 border-b border-red-500/30 bg-red-500/10 px-4 py-1.5 text-xs text-red-300">
          <ShieldAlert className="h-4 w-4" />
          <span>{error}</span>
        </div>
      )}

      {/* Main 1-Screen Split */}
      <main className="grid min-h-0 flex-1 grid-cols-1 gap-3 p-3 lg:grid-cols-12">
        <section className="min-h-[300px] lg:col-span-7">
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
          />
        </section>
      </main>

      <AlertModal open={alertOpen} onClose={() => setAlertOpen(false)} />
    </div>
  );
}
