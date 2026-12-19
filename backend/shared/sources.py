"""External telemetry fetchers for NASA FIRMS and Open-Meteo."""

import csv
from datetime import datetime, timezone
import io
import json
from typing import Dict, List, Tuple
import urllib.request

from shared.corridors import NORTH_INDIA_BBOX


def _http_get_text(url: str, timeout: int = 12) -> str:
    req = urllib.request.Request(
        url,
        headers={"User-Agent": "InversionWatch/1.0 (AWS-Hackathon)"},
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.read().decode("utf-8")


def fetch_firms_hotspots(
    map_key: str,
    bbox: str = NORTH_INDIA_BBOX,
    days: int = 3,
) -> Tuple[List[Dict], Dict]:
    """Fetch VIIRS_SNPP_NRT thermal hotspots from NASA FIRMS CSV API."""
    if not map_key:
        raise ValueError("FIRMS_MAP_KEY is not configured")

    url = (
        f"https://firms.modaps.eosdis.nasa.gov/api/area/csv/"
        f"{map_key}/VIIRS_SNPP_NRT/{bbox}/{days}"
    )
    raw_csv = _http_get_text(url, timeout=14)
    now_utc = datetime.now(timezone.utc)
    hotspots: List[Dict] = []

    reader = csv.DictReader(io.StringIO(raw_csv))
    for row in reader:
        try:
            lat = float(row["latitude"])
            lon = float(row["longitude"])
            frp = float(row.get("frp") or 5.0)
            bright_ti4 = float(row.get("bright_ti4") or 300.0)
            acq_date = row.get("acq_date", "")
            acq_time = (row.get("acq_time") or "0000").zfill(4)
            acq_dt = datetime.strptime(f"{acq_date} {acq_time}", "%Y-%m-%d %H%M").replace(
                tzinfo=timezone.utc
            )
            age_hours = max(0.0, (now_utc - acq_dt).total_seconds() / 3600.0)
            hotspots.append(
                {
                    "lat": lat,
                    "lon": lon,
                    "frp": round(frp, 2),
                    "bright_ti4": round(bright_ti4, 1),
                    "confidence": row.get("confidence", "nominal"),
                    "acq_utc": acq_dt.isoformat(),
                    "age_hours": round(age_hours, 2),
                }
            )
        except (KeyError, ValueError):
            continue

    meta = {
        "source": "NASA FIRMS VIIRS_SNPP_NRT",
        "status": "live",
        "days": days,
        "count": len(hotspots),
        "fetched_at": now_utc.isoformat(),
    }
    return hotspots, meta


def _pick_forecast_index(times: List[str], now_utc: datetime) -> Tuple[int, int]:
    """Return (current_hour_idx, future_6h_end_idx)."""
    target_prefix = now_utc.strftime("%Y-%m-%dT%H:00")
    cur_idx = 0
    for idx, t in enumerate(times):
        if t <= target_prefix:
            cur_idx = idx
        else:
            break
    end_idx = min(len(times), cur_idx + 7)
    return cur_idx, end_idx


def _parse_open_meteo_pair(weather: Dict, aq: Dict, now_utc: datetime) -> Dict:
    wh = weather["hourly"]
    ah = aq["hourly"]
    cur_idx, end_idx = _pick_forecast_index(wh["time"], now_utc)
    future_start = min(cur_idx + 1, len(wh["time"]) - 1)
    window = list(range(future_start, max(future_start + 1, end_idx)))

    worst_idx = max(
        window,
        key=lambda i: (
            (wh["temperature_80m"][i] - wh["temperature_2m"][i]) * 2.0
            - (wh["temperature_2m"][i] - wh["dew_point_2m"][i])
            - (wh["visibility"][i] / 2000.0)
        ),
    )

    pm25_vals = ah.get("pm2_5", [])
    forecast_6h = []
    for i in window:
        pm_val = float(pm25_vals[i]) if i < len(pm25_vals) and pm25_vals[i] is not None else 85.0
        forecast_6h.append(
            {
                "time_utc": wh["time"][i],
                "inversion_delta_c": round(float(wh["temperature_80m"][i] - wh["temperature_2m"][i]), 1),
                "dew_depression_c": round(max(0.0, float(wh["temperature_2m"][i] - wh["dew_point_2m"][i])), 1),
                "visibility_m": round(float(wh["visibility"][i]), 0),
                "pm25_ugm3": round(pm_val, 1),
            }
        )

    pm25 = float(pm25_vals[cur_idx]) if cur_idx < len(pm25_vals) and pm25_vals[cur_idx] is not None else 85.0

    return {
        "forecast_time_utc": wh["time"][cur_idx],
        "temp_2m_c": round(float(wh["temperature_2m"][cur_idx]), 1),
        "temp_80m_c": round(float(wh["temperature_80m"][cur_idx]), 1),
        "dew_point_2m_c": round(float(wh["dew_point_2m"][cur_idx]), 1),
        "visibility_m": round(float(wh["visibility"][cur_idx]), 0),
        "wind_speed_ms": round(float(wh["wind_speed_10m"][cur_idx]), 2),
        "wind_direction_deg": round(float(wh["wind_direction_10m"][cur_idx]), 0),
        "pm25_ugm3": round(pm25, 1),
        "peak_6h": {
            "time_utc": wh["time"][worst_idx],
            "visibility_m": round(float(wh["visibility"][worst_idx]), 0),
            "inversion_delta_c": round(float(wh["temperature_80m"][worst_idx] - wh["temperature_2m"][worst_idx]), 1),
        },
        "forecast_6h": forecast_6h,
        "source_status": "live",
    }


def fetch_open_meteo_batch(points: List[Tuple[float, float]]) -> List[Dict]:
    """Fetch hourly meteorology and PM2.5 for multiple (lat, lon) points in 2 HTTP calls."""
    lats = ",".join(f"{lat:.4f}" for lat, _ in points)
    lons = ",".join(f"{lon:.4f}" for _, lon in points)

    weather_url = (
        f"https://api.open-meteo.com/v1/forecast"
        f"?latitude={lats}&longitude={lons}"
        f"&hourly=temperature_2m,temperature_80m,dew_point_2m,visibility,wind_speed_10m,wind_direction_10m"
        f"&wind_speed_unit=ms&forecast_days=2&timezone=UTC"
    )
    aq_url = (
        f"https://air-quality-api.open-meteo.com/v1/air-quality"
        f"?latitude={lats}&longitude={lons}&hourly=pm2_5&forecast_days=2&timezone=UTC"
    )

    w_raw = json.loads(_http_get_text(weather_url, timeout=14))
    a_raw = json.loads(_http_get_text(aq_url, timeout=14))
    w_list = w_raw if isinstance(w_raw, list) else [w_raw]
    a_list = a_raw if isinstance(a_raw, list) else [a_raw]

    now_utc = datetime.now(timezone.utc)
    return [_parse_open_meteo_pair(w, a, now_utc) for w, a in zip(w_list, a_list)]


def fetch_open_meteo(lat: float, lon: float) -> Dict:
    """Fetch hourly boundary-layer meteorology and PM2.5 for a single point."""
    return fetch_open_meteo_batch([(lat, lon)])[0]
