import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CircleCheck, ShieldAlert, X } from "lucide-react";
import { fetchAdvisory, fetchCorridors, refreshCorridors } from "./api";
import type { AdvisoryResponse, CorridorsSnapshot, LocationCheckResponse } from "./types";
import { AlertModal } from "./components/AlertModal";
import type { AdvisoryState } from "./components/Advisory";
import { CorridorList } from "./components/CorridorList";
import { Header } from "./components/Header";
import { LocationModal } from "./components/LocationModal";
import { MapView, type UserMapPoint } from "./components/MapView";
import { MethodModal } from "./components/MethodModal";
import { RiskPanel } from "./components/RiskPanel";

const POLL_MS = 5 * 60 * 1000;

export default function App() {
  const [snapshot, setSnapshot] = useState<CorridorsSnapshot | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [alertOpen, setAlertOpen] = useState(false);
  const [methodOpen, setMethodOpen] = useState(false);
  const [locationOpen, setLocationOpen] = useState(false);
  const [userPoint, setUserPoint] = useState<UserMapPoint | null>(null);

  const [advisory, setAdvisory] = useState<AdvisoryState>({ loading: false, error: "", data: null });
  const [advisoryNonce, setAdvisoryNonce] = useState(0);
  const advisoryCache = useRef(new Map<string, AdvisoryResponse>());

  const applySnapshot = useCallback((data: CorridorsSnapshot) => {
    setSnapshot(data);
    // First load opens on the highway with the highest score. After that, the choice is the person's.
    setSelectedId((current) => {
      if (current && data.corridors.some((c) => c.id === current)) return current;
      const top = [...data.corridors].sort((a, b) => b.risk_score - a.risk_score)[0];
      return top?.id ?? null;
    });
  }, []);

  const loadSnapshot = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setError("");
      try {
        applySnapshot(await fetchCorridors());
      } catch (err) {
        setError(err instanceof Error ? err.message : "Couldn\u2019t load highway data.");
      } finally {
        setLoading(false);
      }
    },
    [applySnapshot]
  );

  useEffect(() => {
    loadSnapshot();
  }, [loadSnapshot]);

  useEffect(() => {
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible") loadSnapshot(true);
    }, POLL_MS);
    return () => window.clearInterval(id);
  }, [loadSnapshot]);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(""), 3200);
    return () => window.clearTimeout(id);
  }, [toast]);

  const generatedAt = snapshot?.generated_at;
  useEffect(() => {
    if (!generatedAt || !selectedId) return;
    const key = `${selectedId}@${generatedAt}`;
    const hit = advisoryCache.current.get(key);
    if (hit) {
      setAdvisory({ loading: false, error: "", data: hit });
      return;
    }
    let cancelled = false;
    setAdvisory({ loading: true, error: "", data: null });
    fetchAdvisory(selectedId)
      .then((res) => {
        advisoryCache.current.set(key, res);
        if (!cancelled) setAdvisory({ loading: false, error: "", data: res });
      })
      .catch((err: unknown) => {
        if (!cancelled)
          setAdvisory({ loading: false, error: err instanceof Error ? err.message : "failed", data: null });
      });
    return () => {
      cancelled = true;
    };
  }, [selectedId, generatedAt, advisoryNonce]);

  async function handleSync() {
    setSyncing(true);
    setError("");
    try {
      const data = await refreshCorridors();
      applySnapshot(data);
      setToast(`Synced ${data.corridors.length} highways`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sync failed. Try again in a moment.");
    } finally {
      setSyncing(false);
    }
  }

  const corridors = useMemo(() => snapshot?.corridors ?? [], [snapshot]);
  const hotspots = useMemo(() => snapshot?.hotspots ?? [], [snapshot]);
  const selected = corridors.find((c) => c.id === selectedId) ?? null;

  return (
    <div className="flex min-h-dvh flex-col bg-fog-50 text-ink xl:h-dvh xl:overflow-hidden">
      <Header
        snapshot={snapshot}
        syncing={syncing}
        onSync={handleSync}
        onAlerts={() => setAlertOpen(true)}
        onMethod={() => setMethodOpen(true)}
        onLocation={() => setLocationOpen(true)}
      />

      {error && snapshot && (
        <div role="alert" className="flex items-center gap-2 border-b border-[#BE1745]/20 bg-[#F8DCE4] px-4 py-2 text-[13px] text-[#6F0D2A]">
          <ShieldAlert className="h-4 w-4 shrink-0" />
          <span className="min-w-0 flex-1">{error} Showing the last data we have.</span>
          <button type="button" onClick={() => setError("")} aria-label="Dismiss" className="rounded p-1 hover:bg-white/50">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <main className="grid flex-1 grid-cols-1 xl:min-h-0 xl:grid-cols-[304px_minmax(0,1fr)_436px]">
        <aside aria-label="Highways" className="scroll-thin border-b border-fog-200 xl:overflow-y-auto xl:border-b-0 xl:border-r">
          <CorridorList corridors={corridors} selectedId={selectedId} loading={loading && !snapshot} onSelect={setSelectedId} />
        </aside>

        <section aria-label="Map" className="relative h-[58vh] min-h-[380px] xl:h-auto">
          <MapView corridors={corridors} hotspots={hotspots} selectedId={selectedId} userPoint={userPoint} onSelect={setSelectedId} />
        </section>

        <aside aria-label="Selected highway" className="scroll-thin border-t border-fog-200 bg-white xl:overflow-y-auto xl:border-l xl:border-t-0">
          <RiskPanel
            corridor={selected}
            loading={loading}
            loadError={error}
            snapshotAgeMinutes={snapshot?.snapshot_age_minutes ?? 0}
            firmsStatus={snapshot?.firms_meta?.status ?? "live"}
            advisory={advisory}
            onRetryAdvisory={() => setAdvisoryNonce((n) => n + 1)}
            onRetryLoad={() => loadSnapshot()}
          />
        </aside>
      </main>

      {toast && (
        <div
          role="status"
          className="toast-in fixed bottom-5 left-1/2 z-40 flex items-center gap-2 rounded-xl bg-ink px-4 py-2.5 text-[13px] font-medium text-white shadow-[0_12px_30px_-8px_rgba(14,26,35,0.5)]"
        >
          <CircleCheck className="h-4 w-4 text-[#5CC2A5]" />
          {toast}
        </div>
      )}

      <AlertModal open={alertOpen} onClose={() => setAlertOpen(false)} />
      <MethodModal open={methodOpen} onClose={() => setMethodOpen(false)} />
      <LocationModal
        open={locationOpen}
        onClose={() => setLocationOpen(false)}
        onSelectCorridor={setSelectedId}
        onLocationFound={(res: LocationCheckResponse) => {
          const c = corridors.find((x) => x.id === res.nearest_corridor.id);
          let nearestPoint: [number, number] | undefined;
          if (c && c.coordinates.length > 0) {
            nearestPoint = c.coordinates.reduce((best, pt) => {
              const dPt = Math.hypot(pt[0] - res.lon, pt[1] - res.lat);
              const dBest = Math.hypot(best[0] - res.lon, best[1] - res.lat);
              return dPt < dBest ? pt : best;
            }, c.coordinates[0]);
          }
          setUserPoint({ lat: res.lat, lon: res.lon, nearestPoint });
          setSelectedId(res.nearest_corridor.id);
        }}
      />
    </div>
  );
}
