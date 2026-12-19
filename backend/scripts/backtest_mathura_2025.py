"""Backtest InversionWatch physics on the 16 Dec 2025 Mathura Yamuna Expressway super-fog."""

import json
import os
import sys
import urllib.request

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from shared.physics import (
    compute_inversion_score,
    compute_superfog_score,
    evaluate_risk_with_hysteresis,
)

MATHURA_LAT = 27.6120
MATHURA_LON = 77.7450
DATE = "2025-12-16"


def _fetch_json(url: str) -> dict:
    req = urllib.request.Request(url, headers={"User-Agent": "InversionWatch-Backtest/1.0"})
    with urllib.request.urlopen(req, timeout=15) as resp:
        return json.loads(resp.read().decode("utf-8"))


def main():
    w_url = (
        f"https://historical-forecast-api.open-meteo.com/v1/forecast"
        f"?latitude={MATHURA_LAT}&longitude={MATHURA_LON}"
        f"&start_date={DATE}&end_date={DATE}"
        f"&hourly=temperature_2m,temperature_80m,dew_point_2m,visibility,wind_speed_10m"
        f"&wind_speed_unit=ms&timezone=Asia/Kolkata"
    )
    aq_url = (
        f"https://air-quality-api.open-meteo.com/v1/air-quality"
        f"?latitude={MATHURA_LAT}&longitude={MATHURA_LON}"
        f"&start_date={DATE}&end_date={DATE}&hourly=pm2_5&timezone=Asia/Kolkata"
    )

    wh = _fetch_json(w_url)["hourly"]
    ah = _fetch_json(aq_url)["hourly"]
    pm_list = ah.get("pm2_5", [])

    print(f"Backtest: Mathura (Yamuna Expy) | {DATE} (IST)")
    print("Hour  | T2m   | T80m  | Inv(dT) | T-Td  | ModelVis | PM2.5 | Score | Level")
    print("-" * 78)

    prev_level = "LOW"
    for i in range(9):  # 00:00 to 08:00 IST
        t2 = float(wh["temperature_2m"][i])
        t80 = float(wh["temperature_80m"][i])
        td = float(wh["dew_point_2m"][i])
        vis = float(wh["visibility"][i])
        wind = float(wh["wind_speed_10m"][i])
        pm25 = float(pm_list[i]) if i < len(pm_list) and pm_list[i] is not None else 120.0

        inv_d, inv_s = compute_inversion_score(t2, t80)
        dep, fog_s = compute_superfog_score(t2, td, vis, wind)
        res = evaluate_risk_with_hysteresis(
            inversion_score=inv_s,
            superfog_score=fog_s,
            upwind_smoke_score=0.0,
            pm25_ugm3=pm25,
            previous_level=prev_level,
            last_alert_epoch=0,
            now_epoch=i * 3600,
        )
        prev_level = res["risk_level"]
        hh = wh["time"][i][11:16]
        print(
            f"{hh} | {t2:4.1f}C | {t80:4.1f}C | {inv_d:+5.1f}C  | {dep:4.1f}C | "
            f"{vis:6.0f} m | {pm25:5.1f} | {res['risk_score']:5.1f} | {res['risk_level']}"
        )


if __name__ == "__main__":
    main()
