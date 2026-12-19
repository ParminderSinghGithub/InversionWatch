import type { CorridorsSnapshot } from "../types";

export const MATHURA_REPLAY_ADVISORY =
  "Historical Replay (16 Dec 2025, 06:00 IST): Raw weather models reported 8.7 km visibility near Mathura, but a massive +6.8°C warm-air lid and 1.2°C moisture gap locked cold air and haze onto the Yamuna Expressway—triggering the deadly dawn super-fog pile-up.\n\nThis replay demonstrates why InversionWatch fuses 80m–2m temperature inversions and dew-point saturation instead of trusting raw visibility forecasts alone.";

/**
 * Overlay observed 16 Dec 2025 06:00 IST Open-Meteo archive readings onto the
 * Delhi-Agra (Yamuna Expressway) corridor for instant 1-click judge replay.
 */
export function buildMathuraReplaySnapshot(live: CorridorsSnapshot): CorridorsSnapshot {
  const corridors = live.corridors.map((c) => {
    if (c.id !== "delhi-agra") return c;

    return {
      ...c,
      risk_level: "MODERATE" as const,
      risk_score: 45.1,
      previous_level: "MODERATE" as const,
      alert_triggered: false,
      stale: false,
      peak_zone: "Agra / Mathura",
      segments: [
        {
          zone: "Start",
          label: "Greater Noida",
          lat: 28.5355,
          lon: 77.391,
          risk_score: 41.2,
          risk_level: "MODERATE" as const,
          inversion_delta_c: 5.4,
          visibility_m: 9200,
          pm25_ugm3: 84.0,
        },
        {
          zone: "Mid",
          label: "Mid-corridor",
          lat: 27.85,
          lon: 77.69,
          risk_score: 44.0,
          risk_level: "MODERATE" as const,
          inversion_delta_c: 6.1,
          visibility_m: 8660,
          pm25_ugm3: 86.0,
        },
        {
          zone: "End",
          label: "Agra / Mathura",
          lat: 27.1767,
          lon: 78.0081,
          risk_score: 45.1,
          risk_level: "MODERATE" as const,
          inversion_delta_c: 6.8,
          visibility_m: 8660,
          pm25_ugm3: 88.0,
        },
      ],
      physics: {
        ...c.physics,
        inversion_delta_c: 6.8,
        inversion_score: 100.0,
        dew_point_depression_c: 1.2,
        superfog_score: 37.2,
        pm25_score: 29.3,
        upwind_smoke_score: 0.0,
        nearby_hotspots: 0,
        upwind_hotspots: 0,
      },
      meteorology: {
        ...c.meteorology,
        forecast_time_utc: "2025-12-16T00:30:00Z",
        temp_2m_c: 8.8,
        temp_80m_c: 15.6,
        dew_point_2m_c: 7.6,
        visibility_m: 8660,
        wind_speed_ms: 2.12,
        wind_direction_deg: 290,
        pm25_ugm3: 88.0,
        peak_6h: {
          time_utc: "2025-12-16T01:30:00Z",
          visibility_m: 8660,
          inversion_delta_c: 6.5,
        },
        forecast_6h: [
          { time_utc: "2025-12-15T20:30:00Z", inversion_delta_c: 6.4, dew_depression_c: 1.9, visibility_m: 9580, pm25_ugm3: 87.8 },
          { time_utc: "2025-12-15T21:30:00Z", inversion_delta_c: 6.2, dew_depression_c: 1.8, visibility_m: 9580, pm25_ugm3: 85.4 },
          { time_utc: "2025-12-15T22:30:00Z", inversion_delta_c: 6.1, dew_depression_c: 1.5, visibility_m: 8660, pm25_ugm3: 83.6 },
          { time_utc: "2025-12-15T23:30:00Z", inversion_delta_c: 6.8, dew_depression_c: 1.3, visibility_m: 8660, pm25_ugm3: 88.5 },
          { time_utc: "2025-12-16T00:30:00Z", inversion_delta_c: 6.8, dew_depression_c: 1.2, visibility_m: 8660, pm25_ugm3: 88.0 },
          { time_utc: "2025-12-16T01:30:00Z", inversion_delta_c: 6.5, dew_depression_c: 1.2, visibility_m: 8660, pm25_ugm3: 89.9 },
        ],
      },
    };
  });

  return {
    ...live,
    generated_at: "2025-12-16T00:30:00Z",
    snapshot_age_minutes: 0,
    corridors,
  };
}
