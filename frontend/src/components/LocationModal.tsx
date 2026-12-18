import { useState } from "react";
import { LocateFixed, MapPin, Navigation } from "lucide-react";
import { checkLocation } from "../api";
import { RISK, formatVisibility, signed } from "../lib/risk";
import type { LocationCheckResponse } from "../types";
import { Dialog } from "./Dialog";

interface LocationModalProps {
  open: boolean;
  onClose: () => void;
  onSelectCorridor: (id: string) => void;
  onLocationFound: (res: LocationCheckResponse) => void;
}

export function LocationModal({ open, onClose, onSelectCorridor, onLocationFound }: LocationModalProps) {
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
      setError("Browser GPS unavailable. Use a quick North India test point below.");
      return;
    }
    setLoading(true);
    setError("");
    navigator.geolocation.getCurrentPosition(
      (pos) => runCheck(pos.coords.latitude, pos.coords.longitude),
      () => {
        setLoading(false);
        setError("Location permission denied. Try a quick North India test point below.");
      },
      { timeout: 8000 }
    );
  }

  const tone = result ? RISK[result.risk_level] : null;

  return (
    <Dialog open={open} onClose={onClose} titleId="loc-title">
      <div className="flex items-center gap-2">
        <LocateFixed className="h-5 w-5 text-[#17705B]" />
        <h2 id="loc-title" className="font-display text-[24px] font-semibold leading-none">
          Check your location
        </h2>
      </div>
      <p className="mt-2 text-[13px] leading-relaxed text-fog-700">
        Fetches live Open-Meteo boundary-layer meteorology and upwind NASA FIRMS hotspots for your exact GPS coordinates.
      </p>

      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={detectGps}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-lg bg-ink px-3.5 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-fog-700 disabled:opacity-55"
        >
          <LocateFixed className="h-4 w-4 text-lamp" />
          {loading ? "Checking\u2026" : "Use my GPS"}
        </button>
        <button
          type="button"
          onClick={() => runCheck(28.6139, 77.209)}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-lg border border-fog-300 bg-white px-3 py-2 text-[12px] font-medium text-fog-700 hover:border-fog-500 disabled:opacity-55"
        >
          <MapPin className="h-3.5 w-3.5" />
          Test Delhi NCR
        </button>
        <button
          type="button"
          onClick={() => runCheck(27.1767, 78.0081)}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-lg border border-fog-300 bg-white px-3 py-2 text-[12px] font-medium text-fog-700 hover:border-fog-500 disabled:opacity-55"
        >
          <MapPin className="h-3.5 w-3.5" />
          Test Agra
        </button>
      </div>

      {error && <p className="mt-2.5 text-[12px] text-[#9B0F36]">{error}</p>}

      {result && tone && (
        <div className="mt-4 rounded-xl border border-fog-200 bg-fog-50 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-[11px] uppercase tracking-wider text-fog-500">
                Exact spot: {result.lat}, {result.lon}
              </div>
              <div className="font-display text-[26px] font-bold leading-tight" style={{ color: tone.ink }}>
                {tone.label} risk ({result.risk_score}/100)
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
              <div className="text-fog-500">Inversion</div>
              <div className="font-semibold text-ink">{signed(result.physics.inversion_delta_c)}&deg;C</div>
            </div>
            <div>
              <div className="text-fog-500">Visibility</div>
              <div className="font-semibold text-ink">{formatVisibility(result.meteorology.visibility_m)}</div>
            </div>
            <div>
              <div className="text-fog-500">PM2.5</div>
              <div className="font-semibold text-ink">{Math.round(result.meteorology.pm25_ugm3)} &mu;g/m&sup3;</div>
            </div>
          </div>

          <div className="mt-3 flex items-center justify-between border-t border-fog-200 pt-2.5 text-[12px]">
            <span className="text-fog-700">
              Nearest: <strong>{result.nearest_corridor.name}</strong> ({result.nearest_corridor.distance_km} km)
            </span>
            <button
              type="button"
              onClick={() => {
                onSelectCorridor(result.nearest_corridor.id);
                onClose();
              }}
              className="inline-flex items-center gap-1 font-semibold text-[#17705B] hover:underline"
            >
              <Navigation className="h-3.5 w-3.5" />
              Open route
            </button>
          </div>
        </div>
      )}
    </Dialog>
  );
}
