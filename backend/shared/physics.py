"""Atmospheric physics and alert hysteresis engine for InversionWatch."""

from dataclasses import dataclass
import math
from typing import Dict, Iterable, Tuple

RISK_LEVELS = ("LOW", "MODERATE", "HIGH", "CRITICAL")
HYSTERESIS_BUFFER = 6.0


def clamp(value: float, low: float = 0.0, high: float = 100.0) -> float:
    return max(low, min(high, value))


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Great-circle distance between two lat/lon points in kilometers."""
    r = 6371.0
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlambda = math.radians(lon2 - lon1)
    a = (
        math.sin(dphi / 2) ** 2
        + math.cos(phi1) * math.cos(phi2) * math.sin(dlambda / 2) ** 2
    )
    return 2 * r * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def initial_bearing_deg(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Compass bearing (0-360 deg, 0=North, 90=East) from point 1 to point 2."""
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    dlambda = math.radians(lon2 - lon1)
    x = math.sin(dlambda) * math.cos(phi2)
    y = math.cos(phi1) * math.sin(phi2) - math.sin(phi1) * math.cos(phi2) * math.cos(dlambda)
    return (math.degrees(math.atan2(x, y)) + 360.0) % 360.0


def compute_inversion_score(temp_2m_c: float, temp_80m_c: float) -> Tuple[float, float]:
    """
    Compute vertical temperature inversion delta (T_80m - T_2m) and 0-100 score.
    Positive delta means warmer air aloft is trapping cold surface air & smoke.
    """
    delta_c = temp_80m_c - temp_2m_c
    if delta_c <= -1.0:
        score = 0.0
    elif delta_c <= 0.0:
        score = (delta_c + 1.0) * 20.0
    else:
        score = 20.0 + (delta_c / 4.0) * 80.0
    return round(delta_c, 2), round(clamp(score), 1)


def compute_superfog_score(
    temp_2m_c: float,
    dew_point_2m_c: float,
    visibility_m: float,
    wind_speed_ms: float,
) -> Tuple[float, float]:
    """
    Compute dew-point depression (T - Td) and 0-100 super-fog risk score.
    Visibility dominates road safety; saturation and calm wind amplify fog persistence.
    """
    dew_depression_c = max(0.0, temp_2m_c - dew_point_2m_c)

    # Visibility component (0-100): <= 150m -> 100, 1000m -> 60, >= 4500m -> 0
    if visibility_m <= 150.0:
        vis_score = 100.0
    elif visibility_m <= 1000.0:
        vis_score = 60.0 + ((1000.0 - visibility_m) / 850.0) * 40.0
    else:
        vis_score = clamp((4500.0 - visibility_m) / 3500.0 * 60.0)

    # Saturation component (0-100): <= 0.5C -> 100, >= 5.0C -> 0
    sat_score = clamp((5.0 - dew_depression_c) / 4.5 * 100.0)

    # Wind stagnation component (0-100): <= 0.5 m/s -> 100, >= 5.0 m/s -> 0
    stag_score = clamp((5.0 - wind_speed_ms) / 4.5 * 100.0)

    superfog_score = 0.55 * vis_score + 0.30 * sat_score + 0.15 * stag_score
    return round(dew_depression_c, 2), round(clamp(superfog_score), 1)


def compute_upwind_hotspot_score(
    corridor_lat: float,
    corridor_lon: float,
    wind_from_deg: float,
    hotspots: Iterable[Dict],
    max_radius_km: float = 150.0,
) -> Dict[str, float]:
    """
    Weight nearby NASA FIRMS hotspots by distance decay, wind-alignment (upwind),
    and satellite observation staleness decay.
    """
    weighted_frp = 0.0
    nearby_count = 0
    upwind_count = 0
    min_age_hours = None

    for spot in hotspots:
        dist_km = haversine_km(corridor_lat, corridor_lon, spot["lat"], spot["lon"])
        if dist_km > max_radius_km:
            continue

        nearby_count += 1
        bearing_to_spot = initial_bearing_deg(corridor_lat, corridor_lon, spot["lat"], spot["lon"])
        # wind_from_deg is the direction wind originates FROM; a spot in that bearing is upwind.
        angle_diff_rad = math.radians(bearing_to_spot - wind_from_deg)
        alignment = math.cos(angle_diff_rad)
        if alignment > 0.25:
            upwind_count += 1
        wind_weight = 0.2 + 0.8 * alignment if alignment > 0 else 0.15

        age_hours = max(0.0, float(spot.get("age_hours", 6.0)))
        if min_age_hours is None or age_hours < min_age_hours:
            min_age_hours = age_hours

        dist_decay = math.exp(-dist_km / 55.0)
        staleness_decay = math.exp(-age_hours / 18.0)
        frp_mw = max(1.0, float(spot.get("frp", 5.0)))

        weighted_frp += frp_mw * wind_weight * dist_decay * staleness_decay

    # Saturates smoothly toward 100 around weighted_frp ~ 120 MW
    score = clamp((1.0 - math.exp(-weighted_frp / 45.0)) * 100.0)
    return {
        "upwind_smoke_score": round(score, 1),
        "weighted_frp_mw": round(weighted_frp, 2),
        "nearby_hotspots": nearby_count,
        "upwind_hotspots": upwind_count,
        "freshest_hotspot_age_h": round(min_age_hours, 1) if min_age_hours is not None else None,
    }


def _raw_level(score: float) -> str:
    if score >= 75.0:
        return "CRITICAL"
    if score >= 55.0:
        return "HIGH"
    if score >= 30.0:
        return "MODERATE"
    return "LOW"


def evaluate_risk_with_hysteresis(
    inversion_score: float,
    superfog_score: float,
    upwind_smoke_score: float,
    pm25_ugm3: float,
    previous_level: str = "LOW",
    last_alert_epoch: int = 0,
    now_epoch: int = 0,
    cooldown_minutes: int = 180,
) -> Dict:
    """
    Combine physics + smoke scores and apply hysteresis + cooldown to avoid alert spam.
    """
    pm25_score = clamp((pm25_ugm3 / 300.0) * 100.0)
    composite = (
        0.25 * inversion_score
        + 0.45 * superfog_score
        + 0.15 * upwind_smoke_score
        + 0.15 * pm25_score
    )
    composite = round(clamp(composite), 1)

    candidate = _raw_level(composite)
    prev = previous_level if previous_level in RISK_LEVELS else "LOW"
    prev_idx = RISK_LEVELS.index(prev)
    cand_idx = RISK_LEVELS.index(candidate)

    # Upgrade immediately; downgrade only if score drops past the hysteresis buffer
    if cand_idx >= prev_idx:
        new_level = candidate
    else:
        thresholds = {"CRITICAL": 75.0, "HIGH": 55.0, "MODERATE": 30.0, "LOW": 0.0}
        if composite < (thresholds[prev] - HYSTERESIS_BUFFER):
            new_level = candidate
        else:
            new_level = prev

    new_idx = RISK_LEVELS.index(new_level)
    escalated = new_idx > prev_idx and new_level in ("HIGH", "CRITICAL")
    cooldown_elapsed = (now_epoch - last_alert_epoch) >= (cooldown_minutes * 60)
    should_alert = bool(escalated and cooldown_elapsed)

    return {
        "risk_score": composite,
        "pm25_score": round(pm25_score, 1),
        "risk_level": new_level,
        "previous_level": prev,
        "should_alert": should_alert,
    }
