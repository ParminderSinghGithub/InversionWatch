"""Unit tests for InversionWatch atmospheric physics and hysteresis."""

import os
import sys
import unittest

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from shared.corridors import CORRIDORS, CORRIDOR_MAP
from shared.physics import (
    compute_inversion_score,
    compute_superfog_score,
    compute_upwind_hotspot_score,
    evaluate_risk_with_hysteresis,
)


class TestPhysicsEngine(unittest.TestCase):
    def test_corridors_loaded(self):
        self.assertEqual(len(CORRIDORS), 7)
        self.assertIn("delhi-agra", CORRIDOR_MAP)
        self.assertIn("ludhiana-chandigarh", CORRIDOR_MAP)
        self.assertIn("delhi-meerut", CORRIDOR_MAP)
        self.assertIn("delhi-chandigarh", CORRIDOR_MAP)
        self.assertIn("agra-lucknow", CORRIDOR_MAP)
        self.assertIn("delhi-jaipur", CORRIDOR_MAP)
        self.assertIn("amritsar-jalandhar", CORRIDOR_MAP)

    def test_inversion_positive_vs_negative(self):
        delta_inv, score_inv = compute_inversion_score(temp_2m_c=7.0, temp_80m_c=10.0)
        self.assertEqual(delta_inv, 3.0)
        self.assertEqual(score_inv, 80.0)

        _, score_max = compute_inversion_score(temp_2m_c=6.0, temp_80m_c=10.0)
        self.assertEqual(score_max, 100.0)

        delta_norm, score_norm = compute_inversion_score(temp_2m_c=18.0, temp_80m_c=16.5)
        self.assertEqual(delta_norm, -1.5)
        self.assertEqual(score_norm, 0.0)

    def test_superfog_conditions(self):
        dep_fog, score_fog = compute_superfog_score(
            temp_2m_c=6.5, dew_point_2m_c=6.0, visibility_m=120.0, wind_speed_ms=0.5
        )
        self.assertEqual(dep_fog, 0.5)
        self.assertGreater(score_fog, 95.0)

        dep_clear, score_clear = compute_superfog_score(
            temp_2m_c=22.0, dew_point_2m_c=10.0, visibility_m=10000.0, wind_speed_ms=6.0
        )
        self.assertEqual(dep_clear, 12.0)
        self.assertEqual(score_clear, 0.0)

    def test_upwind_vs_downwind_hotspot(self):
        # Corridor at (28.0, 77.5); wind blowing FROM West (270 deg)
        upwind_spot = [{"lat": 28.0, "lon": 77.2, "frp": 35.0, "age_hours": 1.0}]
        downwind_spot = [{"lat": 28.0, "lon": 77.8, "frp": 35.0, "age_hours": 1.0}]

        res_up = compute_upwind_hotspot_score(28.0, 77.5, 270.0, upwind_spot)
        res_down = compute_upwind_hotspot_score(28.0, 77.5, 270.0, downwind_spot)

        self.assertEqual(res_up["upwind_hotspots"], 1)
        self.assertEqual(res_down["upwind_hotspots"], 0)
        self.assertGreater(res_up["upwind_smoke_score"], res_down["upwind_smoke_score"])

        # Stale hotspot decays
        stale_spot = [{"lat": 28.0, "lon": 77.2, "frp": 35.0, "age_hours": 36.0}]
        res_stale = compute_upwind_hotspot_score(28.0, 77.5, 270.0, stale_spot)
        self.assertGreater(res_up["upwind_smoke_score"], res_stale["upwind_smoke_score"])

    def test_hysteresis_and_cooldown(self):
        # Escalation from MODERATE -> HIGH triggers alert when cooldown elapsed
        res = evaluate_risk_with_hysteresis(
            inversion_score=70.0,
            superfog_score=70.0,
            upwind_smoke_score=50.0,
            pm25_ugm3=180.0,
            previous_level="MODERATE",
            last_alert_epoch=0,
            now_epoch=20000,
        )
        self.assertEqual(res["risk_level"], "HIGH")
        self.assertTrue(res["should_alert"])

        # Small dip to 52 (above 55 - 6 = 49 buffer) stays HIGH (no oscillation)
        res_hold = evaluate_risk_with_hysteresis(
            inversion_score=55.0,
            superfog_score=55.0,
            upwind_smoke_score=40.0,
            pm25_ugm3=165.0,
            previous_level="HIGH",
            last_alert_epoch=20000,
            now_epoch=21800,
        )
        self.assertGreaterEqual(res_hold["risk_score"], 49.0)
        self.assertLess(res_hold["risk_score"], 55.0)
        self.assertEqual(res_hold["risk_level"], "HIGH")
        self.assertFalse(res_hold["should_alert"])

        # Escalation within cooldown does NOT re-alert
        res_cd = evaluate_risk_with_hysteresis(
            inversion_score=95.0,
            superfog_score=95.0,
            upwind_smoke_score=80.0,
            pm25_ugm3=280.0,
            previous_level="HIGH",
            last_alert_epoch=20000,
            now_epoch=21800,
            cooldown_minutes=180,
        )
        self.assertEqual(res_cd["risk_level"], "CRITICAL")
        self.assertFalse(res_cd["should_alert"])


if __name__ == "__main__":
    unittest.main()
