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
from shared.sources import fetch_firms_hotspots, fetch_open_meteo_batch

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


def score_point(
    lat: float, lon: float, met: Dict, hotspots: List[Dict], prev_level: str = "LOW",
    last_alert_epoch: int = 0, now_epoch: int = 0,
) -> Dict:
    """Compute full physics + risk score for a single lat/lon reading."""
    inv_delta, inv_score = compute_inversion_score(met["temp_2m_c"], met["temp_80m_c"])
    dew_dep, fog_score = compute_superfog_score(
        met["temp_2m_c"],
        met["dew_point_2m_c"],
        met["visibility_m"],
        met["wind_speed_ms"],
    )
    smoke_metrics = compute_upwind_hotspot_score(
        lat, lon, met["wind_direction_deg"], hotspots
    )
    risk = evaluate_risk_with_hysteresis(
        inversion_score=inv_score,
        superfog_score=fog_score,
        upwind_smoke_score=smoke_metrics["upwind_smoke_score"],
        pm25_ugm3=met["pm25_ugm3"],
        previous_level=prev_level,
        last_alert_epoch=last_alert_epoch,
        now_epoch=now_epoch,
    )
    return {
        "risk": risk,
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


def _fetch_corridor_segments_meteo(
    corridor: Corridor, cached_corridors: Dict[str, Dict]
) -> Tuple[str, List[Dict], bool]:
    segs = corridor.segments()
    points = [pt for _, _, pt in segs]
    try:
        return corridor.id, fetch_open_meteo_batch(points), False
    except Exception as exc:
        print(json.dumps({"event": "openmeteo_fallback", "corridor": corridor.id, "error": str(exc)}))
        prev_met = cached_corridors.get(corridor.id, {}).get("meteorology")
        if prev_met:
            fallback_met = {**prev_met, "source_status": "cached_fallback"}
            return corridor.id, [fallback_met for _ in points], True
        raise


def run_ingestion(
    firms_map_key: str,
    bucket_name: str,
    table_name: str,
    sns_topic_arn: str = "",
) -> Dict:
    """Fetch 3-segment telemetry in parallel, compute physics + hysteresis, persist S3/DDB."""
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

    # 2. Fetch Open-Meteo for all 7 corridors (3 segments each = 21 points) in parallel
    meteo_by_id: Dict[str, Tuple[List[Dict], bool]] = {}
    with ThreadPoolExecutor(max_workers=len(CORRIDORS)) as pool:
        for cid, mets, is_stale in pool.map(
            lambda c: _fetch_corridor_segments_meteo(c, cached_corridors), CORRIDORS
        ):
            meteo_by_id[cid] = (mets, is_stale)

    corridor_results: List[Dict] = []
    alerts_sent = 0

    # 3. Evaluate all 3 segments per corridor and use the worst-case segment for corridor risk
    for corridor in CORRIDORS:
        c_dict = corridor.to_dict()
        seg_mets, weather_stale = meteo_by_id[corridor.id]
        seg_defs = corridor.segments()

        ddb_item = ddb.get_item(Key={"corridor_id": corridor.id}).get("Item", {})
        prev_level = ddb_item.get("risk_level", "LOW")
        last_alert_epoch = int(ddb_item.get("last_alert_epoch", 0))

        evaluated_segments: List[Dict] = []
        for (zone, label, (slat, slon)), smet in zip(seg_defs, seg_mets):
            ev = score_point(slat, slon, smet, hotspots)
            evaluated_segments.append(
                {
                    "zone": zone,
                    "label": label,
                    "lat": slat,
                    "lon": slon,
                    "risk_score": ev["risk"]["risk_score"],
                    "risk_level": ev["risk"]["risk_level"],
                    "inversion_delta_c": ev["physics"]["inversion_delta_c"],
                    "visibility_m": smet["visibility_m"],
                    "pm25_ugm3": smet["pm25_ugm3"],
                    "_eval": ev,
                }
            )

        worst_seg = max(evaluated_segments, key=lambda s: s["risk_score"])
        worst_ev = worst_seg["_eval"]
        met = worst_ev["meteorology"]
        physics = worst_ev["physics"]

        # Apply hysteresis & cooldown against corridor's DynamoDB state
        risk = evaluate_risk_with_hysteresis(
            inversion_score=physics["inversion_score"],
            superfog_score=physics["superfog_score"],
            upwind_smoke_score=physics["upwind_smoke_score"],
            pm25_ugm3=met["pm25_ugm3"],
            previous_level=prev_level,
            last_alert_epoch=last_alert_epoch,
            now_epoch=now_epoch,
        )

        new_alert_epoch = now_epoch if risk["should_alert"] else last_alert_epoch
        if risk["should_alert"] and sns and sns_topic_arn:
            friendly = "SEVERE" if risk["risk_level"] == "CRITICAL" else "DANGER"
            vis_m = float(met["visibility_m"])
            vis_text = f"{round(vis_m)} m" if vis_m < 1000 else f"{vis_m / 1000:.1f} km"
            action = (
                "Avoid non-essential travel; use low-beam fog lights and exit safely if already driving."
                if risk["risk_level"] == "CRITICAL"
                else "Slow down, keep headlights on low beam (never high beam), and double your braking distance."
            )
            msg = (
                f"InversionWatch {friendly} Fog Alert — {corridor.name} ({corridor.highway})\n\n"
                f"Risk Score: {risk['risk_score']}/100 ({friendly})\n"
                f"Worst Stretch: {worst_seg['label']}\n"
                f"Current Visibility: {vis_text} | Trapped Cold Air: {physics['inversion_delta_c']:+.1f} C | "
                f"Upwind Fires: {physics['upwind_hotspots']}\n\n"
                f"Driver Advice: {action}\n\n"
                f"Live Highway Radar: https://inversionwatch.amplify.app/"
            )
            sns.publish(
                TopicArn=sns_topic_arn,
                Subject=f"InversionWatch {friendly} Alert: {corridor.name}",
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

        clean_segments = [
            {k: v for k, v in s.items() if k != "_eval"} for s in evaluated_segments
        ]
        corridor_results.append(
            {
                **c_dict,
                "risk_level": risk["risk_level"],
                "risk_score": risk["risk_score"],
                "previous_level": risk["previous_level"],
                "alert_triggered": risk["should_alert"],
                "stale": firms_stale or weather_stale,
                "peak_zone": worst_seg["label"],
                "segments": clean_segments,
                "physics": physics,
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
