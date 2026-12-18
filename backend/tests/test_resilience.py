"""Resilience, fallback, hysteresis oscillation, and API contract tests."""

import json
import os
import sys
import unittest
import types
from unittest.mock import MagicMock, patch

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

# Provide lightweight boto3/botocore stubs when running tests outside Lambda runtime
if "boto3" not in sys.modules:
    sys.modules["boto3"] = MagicMock()
if "botocore" not in sys.modules:
    botocore_mod = types.ModuleType("botocore")
    botocore_exc = types.ModuleType("botocore.exceptions")

    class ClientError(Exception):
        def __init__(self, error_response, operation_name):
            super().__init__(operation_name)
            self.response = error_response

    botocore_exc.ClientError = ClientError
    botocore_mod.exceptions = botocore_exc
    sys.modules["botocore"] = botocore_mod
    sys.modules["botocore.exceptions"] = botocore_exc

from shared.corridors import CORRIDORS
from shared.physics import evaluate_risk_with_hysteresis
from shared.pipeline import run_ingestion


class TestSystemResilience(unittest.TestCase):
    def test_hysteresis_prevents_oscillation_spam(self):
        """Simulate noisy risk scores hovering around HIGH threshold (55); only 1 alert fires."""
        alerts = 0
        level = "MODERATE"
        last_alert = 0
        now = 100_000

        # Sequence of scores hovering near 55: 56 -> 53 -> 57 -> 52 -> 58 -> 47 (drops below 49) -> 56
        # Achieved by varying inversion & superfog inputs
        scenarios = [
            (72.0, 72.0, 30.0, 120.0),  # ~56.4 -> HIGH (alert 1)
            (65.0, 65.0, 25.0, 100.0),  # ~53.8 -> stays HIGH (above 49 buffer)
            (74.0, 72.0, 30.0, 120.0),  # ~57.1 -> stays HIGH (no re-alert)
            (62.0, 62.0, 25.0, 100.0),  # ~51.7 -> stays HIGH
            (40.0, 40.0, 10.0, 50.0),   # ~31.7 -> drops to MODERATE (<49)
            (72.0, 72.0, 30.0, 120.0),  # ~56.4 -> HIGH again, but within 180m cooldown -> NO alert
        ]

        for idx, (inv, fog, smoke, pm25) in enumerate(scenarios):
            res = evaluate_risk_with_hysteresis(
                inversion_score=inv,
                superfog_score=fog,
                upwind_smoke_score=smoke,
                pm25_ugm3=pm25,
                previous_level=level,
                last_alert_epoch=last_alert,
                now_epoch=now + idx * 600,  # 10-min steps
                cooldown_minutes=180,
            )
            level = res["risk_level"]
            if res["should_alert"]:
                alerts += 1
                last_alert = now + idx * 600

        self.assertEqual(alerts, 1)

    @patch("shared.pipeline.boto3")
    @patch("shared.pipeline.fetch_open_meteo_batch")
    @patch("shared.pipeline.fetch_firms_hotspots")
    def test_s3_snapshot_fallback_on_upstream_outage(
        self, mock_firms, mock_meteo, mock_boto3
    ):
        """When NASA FIRMS and Open-Meteo fail, pipeline recovers from S3 cached snapshot."""
        cached_payload = {
            "generated_at": "2026-12-17T10:00:00+00:00",
            "hotspots": [
                {"lat": 28.1, "lon": 77.3, "frp": 24.0, "bright_ti4": 315.0, "age_hours": 3.0}
            ],
            "corridors": [
                {
                    "id": c.id,
                    "meteorology": {
                        "forecast_time_utc": "2026-12-17T12:00",
                        "temp_2m_c": 8.0,
                        "temp_80m_c": 11.0,
                        "dew_point_2m_c": 7.2,
                        "visibility_m": 400.0,
                        "wind_speed_ms": 0.9,
                        "wind_direction_deg": 280.0,
                        "pm25_ugm3": 210.0,
                        "source_status": "live",
                    },
                }
                for c in CORRIDORS
            ],
        }

        mock_s3 = MagicMock()
        mock_s3.get_object.return_value = {
            "Body": MagicMock(read=lambda: json.dumps(cached_payload).encode("utf-8"))
        }
        mock_table = MagicMock()
        mock_table.get_item.return_value = {"Item": {"corridor_id": "delhi-agra", "risk_level": "LOW", "last_alert_epoch": 0}}
        mock_ddb = MagicMock()
        mock_ddb.Table.return_value = mock_table
        mock_sns = MagicMock()

        def client_side_effect(service):
            return {"s3": mock_s3, "sns": mock_sns}[service]

        mock_boto3.client.side_effect = client_side_effect
        mock_boto3.resource.return_value = mock_ddb

        # Simulate upstream API outages
        mock_firms.side_effect = TimeoutError("NASA FIRMS timeout")
        mock_meteo.side_effect = ConnectionError("Open-Meteo unreachable")

        snapshot = run_ingestion(
            firms_map_key="dummy",
            bucket_name="test-bucket",
            table_name="test-table",
            sns_topic_arn="arn:aws:sns:ap-southeast-2:123:test",
        )

        self.assertEqual(snapshot["firms_meta"]["status"], "cached_fallback")
        self.assertEqual(len(snapshot["corridors"]), 7)
        self.assertTrue(all(c["stale"] for c in snapshot["corridors"]))
        self.assertEqual(mock_s3.put_object.call_count, 2)  # latest.json + archive


if __name__ == "__main__":
    unittest.main()
