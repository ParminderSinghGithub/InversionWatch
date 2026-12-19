import { useState } from "react";
import { LocateFixed, Navigation } from "lucide-react";
import { checkLocation } from "../api";
import { RISK, formatVisibility, signed } from "../lib/risk";
import type { CorridorData, LocationCheckResponse } from "../types";
import { Dialog } from "./Dialog";

function hazeLabel(pm25: number): string {
  if (pm25 < 60) return "Low haze";
  if (pm25 < 120) return "Moderate haze";
  if (pm25 < 250) return "Heavy haze";
  return "Severe smoke";
}
interface LocationModalProps {
  open: boolean;
  corridors: CorridorData[];
  onClose: () => void;
  onSelectCorridor: (id: string) => void;
  onLocationFound: (res: LocationCheckResponse) => void;
}

export function LocationModal({
  open,
  corridors,
  onClose,
  onSelectCorridor,
  onLocationFound,
}: LocationModalProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<LocationCheckResponse | null>(null);

  async function runCheck(lat: number, lon: number) {
    setLoading(true);
    setError("");
    try {
      const res = await checkLocation(lat, lon);
      setResult(res);
      onLocationFound(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not check location");
    } finally {
      setLoading(false);
    }
  }

  function detectGps() {
    if (!navigator.geolocation) {
      setError("Your browser does not support GPS location.");
      return;
    }
    setLoading(true);
    setError("");
    navigator.geolocation.getCurrentPosition(
      (pos) => runCheck(pos.coords.latitude, pos.coords.longitude),
      () => {
        setLoading(false);
        setError("Location permission was denied. Please allow location access in your browser and try again.");
      },
      { timeout: 8000 }
    );
  }

  const tone = result ? RISK[result.risk_level] : null;
  const nearestFull = result
    ? corridors.find((c) => c.id === result.nearest_corridor.id) ?? null
    : null;
  const nearestTone = nearestFull ? RISK[nearestFull.risk_level] : null;

  return (
    <Dialog open={open} onClose={onClose} titleId="loc-title">
      <div className="flex items-center gap-2 pr-6">
        <LocateFixed className="h-5 w-5 shrink-0 text-[#17705B]" />
        <h2 id="loc-title" className="font-display text-[24px] font-semibold leading-none">
          Check your exact location
        </h2>
      </div>
      <p className="mt-2 text-[13px] leading-relaxed text-fog-700">
        Measures fog, air trapping, and smoke right where you are standing &mdash; and connects you to the closest point on our monitored highway network.
      </p>

      <div className="mt-4 flex justify-center">
        <button
          type="button"
          onClick={detectGps}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-xl bg-ink px-6 py-2.5 text-[13px] font-semibold text-white shadow-sm transition-colors hover:bg-fog-700 disabled:opacity-55"
        >
          <LocateFixed className="h-4 w-4 text-lamp" />
          {loading ? "Detecting GPS\u2026" : "Use my GPS"}
        </button>
      </div>

      {error && <p className="mt-2.5 text-[12px] text-[#9B0F36]">{error}</p>}

      {result && tone && (
        <div className="mt-4 space-y-3">
          {/* Card 1: Exact GPS spot */}
          <div className="rounded-xl border border-fog-200 bg-fog-50 p-3.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-[11px] font-medium uppercase tracking-wider text-fog-500">
                  At your exact spot ({result.lat}, {result.lon})
                </div>
                <div className="font-display text-[26px] font-bold leading-tight" style={{ color: tone.ink }}>
                  {tone.label} ({result.risk_score}/100)
                </div>
              </div>
              <span
                className="rounded-lg px-2.5 py-1 font-display text-[20px] font-bold tabular-nums"
                style={{ background: tone.fill, color: tone.on }}
              >
                {result.risk_score}
              </span>
            </div>

            <div className="mt-2.5 grid grid-cols-3 gap-2 border-t border-fog-200 pt-2.5 text-[12px]">
              <div>
                <div className="text-fog-500">Air trap</div>
                <div className="font-semibold text-ink">{signed(result.physics.inversion_delta_c)}&deg;C</div>
              </div>
              <div>
                <div className="text-fog-500">Can see</div>
                <div className="font-semibold text-ink">{formatVisibility(result.meteorology.visibility_m)}</div>
              </div>
              <div>
                <div className="text-fog-500">Air haze</div>
                <div className="font-semibold text-ink">{hazeLabel(result.meteorology.pm25_ugm3)}</div>
              </div>
            </div>
          </div>

          {/* Card 2: Nearest highway comparison */}
          <div className="rounded-xl border border-fog-200 bg-white p-3.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-[11px] font-medium uppercase tracking-wider text-fog-500">
                  Nearest highway &middot; {result.nearest_corridor.distance_km} km away
                </div>
                <div className="mt-0.5 text-[14px] font-bold text-ink">
                  {result.nearest_corridor.name} ({result.nearest_corridor.highway})
                </div>
              </div>
              {nearestFull && nearestTone && (
                <span
                  className="rounded-lg px-2 py-0.5 text-[12px] font-bold"
                  style={{ background: nearestTone.fill, color: nearestTone.on }}
                >
                  {nearestTone.label} {nearestFull.risk_score}
                </span>
              )}
            </div>
            <p className="mt-1.5 text-[12px] text-fog-500">
              Highway scores reflect the worst stretch along that full route{nearestFull?.peak_zone ? ` (currently ${nearestFull.peak_zone})` : ""}, which can differ from your local spot.
            </p>
            <button
              type="button"
              onClick={() => {
                onSelectCorridor(result.nearest_corridor.id);
                onClose();
              }}
              className="mt-2.5 inline-flex items-center gap-1 text-[12px] font-semibold text-[#17705B] hover:underline"
            >
              <Navigation className="h-3.5 w-3.5" />
              Open {result.nearest_corridor.name} forecast
            </button>
          </div>
        </div>
      )}
    </Dialog>
  );
}
