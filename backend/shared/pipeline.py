"""Shared ingestion pipeline and AWS storage helpers for InversionWatch."""

from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from decimal import Decimal
import json
import time
from typing import Any, Dict, List, Optional, Tuple

import boto3
from botocore.exceptions import ClientError

from shared.corridors import CORRIDORS, Corridor
from shared.physics import (
    compute_inversion_score,
    compute_superfog_score,
    compute_upwind_hotspot_score,
    evaluate_risk_with_hysteresis,
)
from shared.sources import fetch_firms_hotspots, fetch_open_meteo

LATEST_SNAPSHOT_KEY = "snapshots/latest.json"


def _to_decimal(obj: Any) -> Any:
    if isinstance(obj, float):
        return Decimal(str(obj))
    if isinstance(obj, dict):
        return {k: _to_decimal(v) for k, v in obj.items()}
    if isinstance(obj, list):
        return [_to_decimal(v) for v in obj]
    return obj


def read_latest_snapshot(s3_client, bucket_name: str) -> Optional[Dict]:
    try:
        resp = s3_client.get_object(Bucket=bucket_name, Key=LATEST_SNAPSHOT_KEY)
        return json.loads(resp["Body"].read().decode("utf-8"))
    except ClientError as exc:
        if exc.response["Error"]["Code"] in ("NoSuchKey", "404"):
            return None
        raise


def write_snapshot(s3_client, bucket_name: str, payload: Dict) -> str:
    now_tag = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H-%M-%SZ")
    archive_key = f"snapshots/{now_tag}.json"
    body = json.dumps(payload, separators=(",", ":"))
    s3_client.put_object(
        Bucket=bucket_name,
        Key=LATEST_SNAPSHOT_KEY,
        Body=body,
        ContentType="application/json",
    )
    s3_client.put_object(
        Bucket=bucket_name,
        Key=archive_key,
        Body=body,
        ContentType="application/json",
    )
    return archive_key


def _fetch_corridor_meteo(
    corridor: Corridor, cached_corridors: Dict[str, Dict]
) -> Tuple[str, Dict, bool]:
    try:
        return corridor.id, fetch_open_meteo(corridor.midpoint[0], corridor.midpoint[1]), False
    except Exception as exc:
        print(json.dumps({"event": "openmeteo_fallback", "corridor": corridor.id, "error": str(exc)}))
        prev_met = cached_corridors.get(corridor.id, {}).get("meteorology")
        if prev_met:
            return corridor.id, {**prev_met, "source_status": "cached_fallback"}, True
        raise


def run_ingestion(
    firms_map_key: str,
    bucket_name: str,
    table_name: str,
    sns_topic_arn: str = "",
) -> Dict:
    """Fetch telemetry in parallel, compute physics + hysteresis, persist S3/DDB, and alert SNS."""
    s3 = boto3.client("s3")
    ddb = boto3.resource("dynamodb").Table(table_name)
    sns = boto3.client("sns") if sns_topic_arn else None

    now_epoch = int(time.time())
    now_iso = datetime.now(timezone.utc).isoformat()
    cached_snapshot = read_latest_snapshot(s3, bucket_name) or {}

    # 1. Fetch NASA FIRMS hotspots with S3 snapshot fallback
    firms_stale = False
    try:
        hotspots, firms_meta = fetch_firms_hotspots(firms_map_key)
    except Exception as exc:
        print(json.dumps({"event": "firms_fallback", "error": str(exc)}))
        hotspots = cached_snapshot.get("hotspots", [])
        firms_stale = True
        firms_meta = {
            "source": "S3 Cached Snapshot (FIRMS fallback)",
            "status": "cached_fallback",
            "count": len(hotspots),
            "fetched_at": cached_snapshot.get("generated_at", now_iso),
        }

    cached_corridors = {
        c["id"]: c for c in cached_snapshot.get("corridors", []) if "id" in c
    }

    # 2. Fetch Open-Meteo for all corridors in parallel
    meteo_by_id: Dict[str, Tuple[Dict, bool]] = {}
    with ThreadPoolExecutor(max_workers=len(CORRIDORS)) as pool:
        for cid, met, is_stale in pool.map(
            lambda c: _fetch_corridor_meteo(c, cached_corridors), CORRIDORS
        ):
            meteo_by_id[cid] = (met, is_stale)

    corridor_results: List[Dict] = []
    alerts_sent = 0

    # 3. Evaluate physics + hysteresis per corridor
    for corridor in CORRIDORS:
        c_dict = corridor.to_dict()
        met, weather_stale = meteo_by_id[corridor.id]

        inv_delta, inv_score = compute_inversion_score(met["temp_2m_c"], met["temp_80m_c"])
        dew_dep, fog_score = compute_superfog_score(
            met["temp_2m_c"],
            met["dew_point_2m_c"],
            met["visibility_m"],
            met["wind_speed_ms"],
        )
        smoke_metrics = compute_upwind_hotspot_score(
            corridor.midpoint[0],
            corridor.midpoint[1],
            met["wind_direction_deg"],
            hotspots,
        )

        ddb_item = ddb.get_item(Key={"corridor_id": corridor.id}).get("Item", {})
        prev_level = ddb_item.get("risk_level", "LOW")
        last_alert_epoch = int(ddb_item.get("last_alert_epoch", 0))

        risk = evaluate_risk_with_hysteresis(
            inversion_score=inv_score,
            superfog_score=fog_score,
            upwind_smoke_score=smoke_metrics["upwind_smoke_score"],
            pm25_ugm3=met["pm25_ugm3"],
            previous_level=prev_level,
            last_alert_epoch=last_alert_epoch,
            now_epoch=now_epoch,
        )

        new_alert_epoch = now_epoch if risk["should_alert"] else last_alert_epoch
        if risk["should_alert"] and sns and sns_topic_arn:
            msg = (
                f"[InversionWatch ALERT] {corridor.name} ({corridor.highway}) escalated "
                f"{risk['previous_level']} -> {risk['risk_level']} (Score: {risk['risk_score']}/100)\n"
                f"Inversion (T80m-T2m): {inv_delta:+.1f} C | Dew Depression: {dew_dep:.1f} C | "
                f"Visibility: {met['visibility_m']:.0f} m | PM2.5: {met['pm25_ugm3']} ug/m3 | "
                f"Upwind FIRMS Hotspots: {smoke_metrics['upwind_hotspots']}"
            )
            sns.publish(
                TopicArn=sns_topic_arn,
                Subject=f"InversionWatch {risk['risk_level']}: {corridor.name}",
                Message=msg,
            )
            alerts_sent += 1

        ddb.put_item(
            Item=_to_decimal(
                {
                    "corridor_id": corridor.id,
                    "risk_level": risk["risk_level"],
                    "risk_score": risk["risk_score"],
                    "last_alert_epoch": new_alert_epoch,
                    "updated_at": now_iso,
                    "updated_epoch": now_epoch,
                    "advisory_text": (
                        ddb_item.get("advisory_text", "")
                        if ddb_item.get("risk_level") == risk["risk_level"]
                        else ""
                    ),
                    "advisory_epoch": (
                        int(ddb_item.get("advisory_epoch", 0))
                        if ddb_item.get("risk_level") == risk["risk_level"]
                        else 0
                    ),
                }
            )
        )

        corridor_results.append(
            {
                **c_dict,
                "risk_level": risk["risk_level"],
                "risk_score": risk["risk_score"],
                "previous_level": risk["previous_level"],
                "alert_triggered": risk["should_alert"],
                "stale": firms_stale or weather_stale,
                "physics": {
                    "inversion_delta_c": inv_delta,
                    "inversion_score": inv_score,
                    "dew_point_depression_c": dew_dep,
                    "superfog_score": fog_score,
                    "pm25_score": risk["pm25_score"],
                    **smoke_metrics,
                },
                "meteorology": met,
            }
        )

    snapshot = {
        "generated_at": now_iso,
        "generated_epoch": now_epoch,
        "firms_meta": firms_meta,
        "corridors": corridor_results,
        "hotspots": hotspots[:250],
    }
    archive_key = write_snapshot(s3, bucket_name, snapshot)

    print(
        json.dumps(
            {
                "event": "ingestion_complete",
                "archive_key": archive_key,
                "hotspots_count": len(hotspots),
                "alerts_sent": alerts_sent,
                "corridors": [
                    {"id": c["id"], "level": c["risk_level"], "score": c["risk_score"]}
                    for c in corridor_results
                ],
            }
        )
    )
    return snapshot
