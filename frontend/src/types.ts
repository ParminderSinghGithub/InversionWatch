export type RiskLevel = "LOW" | "MODERATE" | "HIGH" | "CRITICAL";

export interface Hotspot {
  lat: number;
  lon: number;
  frp: number;
  bright_ti4: number;
  confidence: string;
  acq_utc: string;
  age_hours: number;
}

export interface ForecastPoint {
  time_utc: string;
  inversion_delta_c: number;
  dew_depression_c: number;
  visibility_m: number;
  pm25_ugm3: number;
}

export interface CorridorPhysics {
  inversion_delta_c: number;
  inversion_score: number;
  dew_point_depression_c: number;
  superfog_score: number;
  pm25_score: number;
  upwind_smoke_score: number;
  weighted_frp_mw: number;
  nearby_hotspots: number;
  upwind_hotspots: number;
  freshest_hotspot_age_h: number | null;
}

export interface CorridorMeteorology {
  forecast_time_utc: string;
  temp_2m_c: number;
  temp_80m_c: number;
  dew_point_2m_c: number;
  visibility_m: number;
  wind_speed_ms: number;
  wind_direction_deg: number;
  pm25_ugm3: number;
  peak_6h?: {
    time_utc: string;
    visibility_m: number;
    inversion_delta_c: number;
  };
  forecast_6h?: ForecastPoint[];
  source_status: string;
}

export interface CorridorSegment {
  zone: string;
  label: string;
  lat: number;
  lon: number;
  risk_score: number;
  risk_level: RiskLevel;
  inversion_delta_c: number;
  visibility_m: number;
  pm25_ugm3: number;
}

export interface CorridorData {
  id: string;
  name: string;
  highway: string;
  start_label: string;
  end_label: string;
  length_km: number;
  coordinates: [number, number][];
  midpoint: { lat: number; lon: number };
  risk_level: RiskLevel;
  risk_score: number;
  previous_level: RiskLevel;
  alert_triggered: boolean;
  stale: boolean;
  peak_zone?: string;
  segments?: CorridorSegment[];
  physics: CorridorPhysics;
  meteorology: CorridorMeteorology;
}

export interface LocationCheckResponse {
  lat: number;
  lon: number;
  risk_level: RiskLevel;
  risk_score: number;
  physics: CorridorPhysics;
  meteorology: CorridorMeteorology;
  nearest_corridor: {
    id: string;
    name: string;
    highway: string;
    distance_km: number;
  };
}

export interface CorridorsSnapshot {
  generated_at: string;
  generated_epoch: number;
  snapshot_age_minutes: number;
  firms_meta: {
    source: string;
    status: string;
    count: number;
    fetched_at: string;
  };
  corridors: CorridorData[];
  hotspots: Hotspot[];
}

export interface AdvisoryResponse {
  corridor_id: string;
  advisory: string;
  model: string;
  cached: boolean;
}
