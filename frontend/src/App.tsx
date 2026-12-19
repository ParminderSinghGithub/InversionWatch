import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowUp, BellRing, History, LocateFixed, RefreshCw, ShieldAlert, X } from "lucide-react";
import { fetchAdvisory, fetchCorridors, refreshCorridors } from "./api";
import type { AdvisoryResponse, CorridorData, CorridorsSnapshot, LocationCheckResponse } from "./types";
import { RISK, formatVisibility } from "./lib/risk";
import { MATHURA_REPLAY_ADVISORY, buildMathuraReplaySnapshot } from "./data/mathuraReplay";
import { AlertModal } from "./components/AlertModal";
import type { AdvisoryState } from "./components/Advisory";
import { HeroSection } from "./components/HeroSection";
import { HighwayModal } from "./components/HighwayModal";
import { LocationModal } from "./components/LocationModal";
import { MapView, type UserMapPoint } from "./components/MapView";

const POLL_MS = 5 * 60 * 1000;

// Orbital positions around the map perimeter on desktop (lg+) clearing top controls (+ / - zoom & top-right pills) and bottom legend/actions
const ORBIT_POSITIONS = [
  "lg:left-4 lg:top-24",
  "lg:left-4 lg:top-[48%] lg:-translate-y-1/2",
  "lg:left-4 lg:bottom-16",
  "lg:left-1/2 lg:top-3 lg:-translate-x-1/2",
  "lg:right-4 lg:top-20",
  "lg:right-4 lg:top-[46%] lg:-translate-y-1/2",
  "lg:right-4 lg:bottom-16",
];

const DARK_TEXT: Record<CorridorData["risk_level"], string> = {
  LOW: "#34D399",
  MODERATE: "#FBBF24",
  HIGH: "#FB923C",
  CRITICAL: "#FB7185",
};

function OrbitCard({
  corridor,
  selected,
  onClick,
  className = "",
}: {
  corridor: CorridorData;
  selected: boolean;
  onClick: () => void;
  className?: string;
}) {
  const tone = RISK[corridor.risk_level];
  return (
    <button
      type="button"
      onClick={onClick}
      className={`group flex min-w-[224px] max-w-[250px] shrink-0 flex-col rounded-2xl border bg-slate-950/88 px-3.5 py-2.5 text-left text-white shadow-[0_14px_30px_-10px_rgba(0,0,0,0.65)] backdrop-blur-md transition hover:-translate-y-0.5 hover:bg-slate-900/95 ${
        selected ? "border-amber-400 ring-1 ring-amber-400/50" : "border-white/15 border-t-white/25"
      } ${className}`}
    >
      <div className="flex items-center justify-between gap-2.5">
        <span className="whitespace-nowrap text-[13px] font-bold tracking-tight text-white">
          {corridor.name}
        </span>
        <span
          className="rounded-lg px-2 py-0.5 font-display text-[15px] font-bold leading-none tabular-nums shadow-sm"
          style={{ background: tone.fill, color: tone.on }}
        >
          {corridor.risk_score}
        </span>
      </div>
      <div className="mt-1 flex items-center justify-between text-[11px] text-slate-300">
        <span>{corridor.highway}</span>
        <span className="font-semibold" style={{ color: DARK_TEXT[corridor.risk_level] }}>
          {tone.label}
        </span>
      </div>
      <div className="mt-1 text-[11px] text-slate-400">
        See {formatVisibility(corridor.meteorology.visibility_m)}
      </div>
    </button>
  );
}

export default function App() {
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const mapSectionRef = useRef<HTMLElement | null>(null);

  const [snapshot, setSnapshot] = useState<CorridorsSnapshot | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [modalId, setModalId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState("");
  const [alertOpen, setAlertOpen] = useState(false);
  const [locationOpen, setLocationOpen] = useState(false);
  const [userPoint, setUserPoint] = useState<UserMapPoint | null>(null);
  const [replayMode, setReplayMode] = useState(false);

  const [advisory, setAdvisory] = useState<AdvisoryState>({ loading: false, error: "", data: null });
  const [advisoryNonce, setAdvisoryNonce] = useState(0);
  const advisoryCache = useRef(new Map<string, AdvisoryResponse>());

  const applySnapshot = useCallback((data: CorridorsSnapshot) => {
    setSnapshot(data);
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
        setError(err instanceof Error ? err.message : "Could not load highway data.");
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

  const activeSnapshot = useMemo(() => {
    if (!snapshot) return null;
    return replayMode ? buildMathuraReplaySnapshot(snapshot) : snapshot;
  }, [snapshot, replayMode]);

  const generatedAt = activeSnapshot?.generated_at;
  useEffect(() => {
    if (!generatedAt || !modalId) return;
    if (replayMode && modalId === "delhi-agra") {
      setAdvisory({
        loading: false,
        error: "",
        data: {
          corridor_id: "delhi-agra",
          advisory: MATHURA_REPLAY_ADVISORY,
          model: "historical-backtest-2025-12-16",
          cached: true,
        },
      });
      return;
    }
    const key = `${modalId}@${generatedAt}`;
    const hit = advisoryCache.current.get(key);
    if (hit) {
      setAdvisory({ loading: false, error: "", data: hit });
      return;
    }
    let cancelled = false;
    setAdvisory({ loading: true, error: "", data: null });
    fetchAdvisory(modalId)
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
  }, [modalId, generatedAt, advisoryNonce, replayMode]);

  async function handleSync() {
    setReplayMode(false);
    setSyncing(true);
    setError("");
    try {
      applySnapshot(await refreshCorridors());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Refresh failed.");
    } finally {
      setSyncing(false);
    }
  }

  function openHighway(id: string) {
    setSelectedId(id);
    setModalId(id);
  }

  const corridors = useMemo(() => activeSnapshot?.corridors ?? [], [activeSnapshot]);
  const hotspots = useMemo(() => activeSnapshot?.hotspots ?? [], [activeSnapshot]);
  const modalCorridor = corridors.find((c) => c.id === modalId) ?? null;

  return (
    <div
      ref={scrollerRef}
      className="h-dvh overflow-y-scroll snap-y snap-mandatory scroll-smooth bg-[#070B14] text-ink"
    >
      {/* Page 1: Hero & How It Works */}
      <HeroSection
        snapshot={snapshot}
        syncing={syncing}
        onSync={handleSync}
        onExploreMap={() => mapSectionRef.current?.scrollIntoView({ behavior: "smooth" })}
      />

      {/* Page 2: Full-Screen Map + Orbital Highway Cards */}
      <section
        ref={mapSectionRef}
        aria-label="Live highway map"
        className="relative flex h-dvh shrink-0 snap-start snap-always flex-col overflow-hidden bg-fog-100"
      >
        <div className="relative flex-1">
          <MapView
            corridors={corridors}
            hotspots={hotspots}
            selectedId={selectedId}
            userPoint={userPoint}
            onSelect={openHighway}
          />

          {/* Top-Left Back to Overview Pill */}
          <button
            type="button"
            onClick={() => scrollerRef.current?.scrollTo({ top: 0, behavior: "smooth" })}
            className="absolute left-14 top-3 z-10 flex h-9 items-center gap-1.5 rounded-xl border border-white/15 bg-slate-950/85 px-3 text-[12px] font-semibold text-white shadow-lg backdrop-blur transition hover:-translate-y-0.5 hover:border-amber-400/50 hover:bg-slate-900 hover:shadow-[0_10px_24px_-6px_rgba(245,158,11,0.35)]"
          >
            <ArrowUp className="h-3.5 w-3.5 text-amber-400" />
            <span>Overview</span>
          </button>

          {replayMode && (
            <div className="absolute left-1/2 top-24 z-10 -translate-x-1/2 rounded-full border border-amber-400/50 bg-amber-950/90 px-3.5 py-1 text-[11px] font-semibold text-amber-200 shadow-lg backdrop-blur">
              HISTORICAL REPLAY &middot; 16 DEC 2025 (06:00 IST)
            </div>
          )}

          {/* Bottom-Right Floating Action Pills */}
          <div className="absolute bottom-3 right-3 z-10 flex flex-wrap gap-2">
            <button
              type="button"
              aria-pressed={replayMode}
              onClick={() => {
                setReplayMode((prev) => {
                  const next = !prev;
                  if (next) setSelectedId("delhi-agra");
                  return next;
                });
              }}
              className={`flex h-9 items-center gap-1.5 rounded-xl border px-3 text-[12px] font-semibold shadow-lg backdrop-blur transition ${
                replayMode
                  ? "border-amber-400 bg-amber-400 text-slate-950"
                  : "border-white/15 bg-slate-950/85 text-white hover:bg-slate-900"
              }`}
            >
              <History className="h-3.5 w-3.5" />
              <span>{replayMode ? "Exit Replay" : "Replay: Dec 16"}</span>
            </button>
            <button
              type="button"
              onClick={() => setLocationOpen(true)}
              className="flex h-9 items-center gap-1.5 rounded-xl border border-white/15 bg-slate-950/85 px-3 text-[12px] font-semibold text-white shadow-lg backdrop-blur transition hover:bg-slate-900"
            >
              <LocateFixed className="h-3.5 w-3.5 text-emerald-400" />
              <span>Check my area</span>
            </button>
            <button
              type="button"
              onClick={handleSync}
              disabled={syncing || loading}
              className="flex h-9 items-center gap-1.5 rounded-xl border border-white/15 bg-slate-950/85 px-3 text-[12px] font-semibold text-white shadow-lg backdrop-blur transition hover:bg-slate-900 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} />
              <span>{syncing ? "Updating…" : "Refresh"}</span>
            </button>
            <button
              type="button"
              onClick={() => setAlertOpen(true)}
              className="flex h-9 items-center gap-1.5 rounded-xl bg-amber-400 px-3.5 text-[12px] font-bold text-slate-950 shadow-lg transition hover:bg-amber-300"
            >
              <BellRing className="h-3.5 w-3.5" />
              <span>Fog alerts</span>
            </button>
          </div>

          {error && (
            <div className="absolute left-1/2 top-16 z-20 flex -translate-x-1/2 items-center gap-2 rounded-xl bg-red-950/95 px-3.5 py-2 text-[12px] text-red-100 shadow-lg">
              <ShieldAlert className="h-4 w-4 shrink-0" />
              <span>{error}</span>
              <button type="button" onClick={() => setError("")} aria-label="Dismiss">
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Orbital Highway Cards around the map (Desktop) */}
          <div className="pointer-events-none absolute inset-0 z-10 hidden lg:block">
            {corridors.map((c, idx) => (
              <div
                key={c.id}
                className={`pointer-events-auto absolute ${ORBIT_POSITIONS[idx] ?? ""}`}
              >
                <OrbitCard
                  corridor={c}
                  selected={c.id === selectedId}
                  onClick={() => openHighway(c.id)}
                />
              </div>
            ))}
          </div>
        </div>

        {/* Mobile / Tablet Highway Strip */}
        <div className="flex gap-2 overflow-x-auto border-t border-slate-800 bg-slate-950/95 px-3 py-2.5 lg:hidden">
          {corridors.map((c) => (
            <OrbitCard
              key={c.id}
              corridor={c}
              selected={c.id === selectedId}
              onClick={() => openHighway(c.id)}
            />
          ))}
        </div>

        {/* Subtle Footer Strip */}
        <footer className="flex items-center justify-between border-t border-slate-800/80 bg-[#070B14] px-4 py-1.5 text-[11px] text-slate-300">
          <span className="flex items-center gap-2">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                snapshot?.firms_meta?.status === "live" ? "bg-emerald-400" : "bg-amber-400"
              }`}
            />
            <span>InversionWatch &middot; North India Winter Fog Radar</span>
          </span>
          <span className="hidden sm:inline">Click any highway card or road line for driving advice &amp; 6-hour forecast</span>
        </footer>
      </section>

      {/* Highway Detail Popup */}
      <HighwayModal
        corridor={modalCorridor}
        advisory={advisory}
        snapshotAgeMinutes={snapshot?.snapshot_age_minutes ?? 0}
        onClose={() => setModalId(null)}
        onRetryAdvisory={() => setAdvisoryNonce((n) => n + 1)}
      />

      <AlertModal open={alertOpen} onClose={() => setAlertOpen(false)} />

      <LocationModal
        open={locationOpen}
        corridors={corridors}
        onClose={() => setLocationOpen(false)}
        onSelectCorridor={openHighway}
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
