"""HTTP API Lambda handler for InversionWatch."""

import json
import os
import re
import time
from typing import Dict

import boto3

from shared.corridors import CORRIDORS
from shared.physics import haversine_km
from shared.pipeline import read_latest_snapshot, run_ingestion, score_point
from shared.sources import fetch_open_meteo

EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
BEDROCK_MODEL_ID = os.environ.get("BEDROCK_MODEL_ID", "apac.amazon.nova-micro-v1:0")


def _response(status_code: int, body: Dict) -> Dict:
    return {
        "statusCode": status_code,
        "headers": {
            "Content-Type": "application/json",
            "Access-Control-Allow-Origin": "*",
            "Access-Control-Allow-Headers": "Content-Type",
            "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
        },
        "body": json.dumps(body),
    }


def _fallback_advisory(corridor: Dict) -> str:
    p = corridor["physics"]
    m = corridor["meteorology"]
    vis_m = float(m["visibility_m"])
    vis_text = f"{round(vis_m)} m" if vis_m < 1000 else f"{vis_m / 1000:.1f} km"
    level = corridor["risk_level"]

    trapped = p["inversion_delta_c"] > 0.5
    wet = p["dew_point_depression_c"] < 2.0
    smoky = m["pm25_ugm3"] >= 150

    causes = []
    if trapped:
        causes.append("warm air above is trapping cold air near the road")
    if wet:
        causes.append("air is nearly saturated with moisture")
    if p["upwind_hotspots"] > 0:
        causes.append(f"{p['upwind_hotspots']} nearby fire(s) are blowing smoke toward the route")
    elif smoky:
        causes.append("heavy haze is lingering at road level")

    why = "; ".join(causes).capitalize() if causes else "Road conditions are relatively clear right now"
    peak = f" near {corridor['peak_zone']}" if corridor.get("peak_zone") else ""

    if level == "CRITICAL":
        action = "Avoid non-essential travel. If already driving, exit safely or use low-beam fog lights at slow speed with hazard awareness."
    elif level == "HIGH":
        action = "Slow down, keep headlights on low beam (never high beam in fog), double your following distance, and avoid overtaking."
    elif level == "MODERATE":
        action = "Drive with caution: keep low-beam lights ready, watch for sudden fog pockets in low-lying stretches, and leave extra braking space."
    else:
        action = "Normal driving conditions, though early-morning fog can still form quickly near open fields and rivers."

    return f"{why}{peak}, with visibility around {vis_text}.\n\n{action}"


def _generate_bedrock_advisory(corridor: Dict) -> Dict:
    ddb = boto3.resource("dynamodb").Table(os.environ["TABLE_NAME"])
    cid = corridor["id"]
    now_epoch = int(time.time())

    item = ddb.get_item(Key={"corridor_id": cid}).get("Item", {})
    cached_text = item.get("advisory_v2_text", "")
    cached_epoch = int(item.get("advisory_v2_epoch", 0))
    if cached_text and (now_epoch - cached_epoch) < 1800:
        return {"corridor_id": cid, "advisory": cached_text, "model": BEDROCK_MODEL_ID, "cached": True}

    p = corridor["physics"]
    m = corridor["meteorology"]
    prompt = (
        f"You are an atmospheric & highway safety advisor for North India winter super-fog.\n"
        f"Write a concise 3-sentence grounded route advisory for {corridor['name']} ({corridor['highway']}).\n"
        f"Cite ONLY these exact observed metrics (do not invent any numbers):\n"
        f"- Risk Level: {corridor['risk_level']} ({corridor['risk_score']}/100)\n"
        f"- Vertical Inversion (T_80m - T_2m): {p['inversion_delta_c']:+.1f} C\n"
        f"- Dew-Point Depression (T - Td): {p['dew_point_depression_c']:.1f} C\n"
        f"- Visibility: {m['visibility_m']:.0f} m | Wind: {m['wind_speed_ms']} m/s from {m['wind_direction_deg']} deg\n"
        f"- PM2.5: {m['pm25_ugm3']} ug/m3 | Upwind NASA FIRMS Hotspots: {p['upwind_hotspots']}\n"
        f"Include one concrete driving/commuter action."
    )

    try:
        bedrock = boto3.client("bedrock-runtime")
        resp = bedrock.converse(
            modelId=BEDROCK_MODEL_ID,
            messages=[{"role": "user", "content": [{"text": prompt}]}],
            inferenceConfig={"maxTokens": 180, "temperature": 0.2},
        )
        advisory_text = resp["output"]["message"]["content"][0]["text"].strip()
        model_used = BEDROCK_MODEL_ID
    except Exception as exc:
        print(json.dumps({"event": "bedrock_fallback", "corridor_id": cid, "error": str(exc)}))
        advisory_text = _fallback_advisory(corridor)
        model_used = "physics-grounded-advisor"

    ddb.update_item(
        Key={"corridor_id": cid},
        UpdateExpression="SET advisory_v2_text = :t, advisory_v2_epoch = :e",
        ExpressionAttributeValues={":t": advisory_text, ":e": now_epoch},
    )
    return {"corridor_id": cid, "advisory": advisory_text, "model": model_used, "cached": False}


def lambda_handler(event, context):
    route_key = event.get("routeKey", "")
    method = event.get("requestContext", {}).get("http", {}).get("method", "GET")
    path = event.get("rawPath", "/")

    if method == "OPTIONS":
        return _response(200, {"ok": True})

    s3 = boto3.client("s3")
    bucket_name = os.environ["BUCKET_NAME"]

    if path.endswith("/corridors") and method == "GET":
        snapshot = read_latest_snapshot(s3, bucket_name)
        if not snapshot:
            snapshot = run_ingestion(
                firms_map_key=os.environ.get("FIRMS_MAP_KEY", ""),
                bucket_name=bucket_name,
                table_name=os.environ["TABLE_NAME"],
                sns_topic_arn=os.environ.get("SNS_TOPIC_ARN", ""),
            )
        age_minutes = round((time.time() - snapshot.get("generated_epoch", time.time())) / 60.0, 1)
        return _response(200, {**snapshot, "snapshot_age_minutes": max(0.0, age_minutes)})

    if path.endswith("/refresh") and method == "POST":
        snapshot = run_ingestion(
            firms_map_key=os.environ.get("FIRMS_MAP_KEY", ""),
            bucket_name=bucket_name,
            table_name=os.environ["TABLE_NAME"],
            sns_topic_arn=os.environ.get("SNS_TOPIC_ARN", ""),
        )
        return _response(200, {**snapshot, "snapshot_age_minutes": 0.0})

    try:
        payload = json.loads(event.get("body") or "{}")
    except json.JSONDecodeError:
        return _response(400, {"error": "Invalid JSON body"})

    if path.endswith("/advisory") and method == "POST":
        corridor_id = payload.get("corridor_id")
        snapshot = read_latest_snapshot(s3, bucket_name)
        if not snapshot:
            return _response(404, {"error": "No snapshot available yet"})
        corridor = next((c for c in snapshot.get("corridors", []) if c["id"] == corridor_id), None)
        if not corridor:
            return _response(404, {"error": f"Unknown corridor_id: {corridor_id}"})
        return _response(200, _generate_bedrock_advisory(corridor))

    if path.endswith("/check-location") and method == "POST":
        try:
            lat = float(payload["lat"])
            lon = float(payload["lon"])
        except (KeyError, TypeError, ValueError):
            return _response(400, {"error": "Provide numeric lat and lon"})
        if not (-90.0 <= lat <= 90.0 and -180.0 <= lon <= 180.0):
            return _response(400, {"error": "Coordinates out of range"})

        snapshot = read_latest_snapshot(s3, bucket_name) or {}
        hotspots = snapshot.get("hotspots", [])
        met = fetch_open_meteo(lat, lon)
        ev = score_point(lat, lon, met, hotspots)

        nearest = min(
            CORRIDORS,
            key=lambda c: haversine_km(lat, lon, c.midpoint[0], c.midpoint[1]),
        )
        dist_km = round(haversine_km(lat, lon, nearest.midpoint[0], nearest.midpoint[1]), 1)

        return _response(
            200,
            {
                "lat": round(lat, 4),
                "lon": round(lon, 4),
                "risk_level": ev["risk"]["risk_level"],
                "risk_score": ev["risk"]["risk_score"],
                "physics": ev["physics"],
                "meteorology": ev["meteorology"],
                "nearest_corridor": {
                    "id": nearest.id,
                    "name": nearest.name,
                    "highway": nearest.highway,
                    "distance_km": dist_km,
                },
            },
        )

    if path.endswith("/subscribe") and method == "POST":
        email = (payload.get("email") or "").strip()
        if not EMAIL_RE.match(email):
            return _response(400, {"error": "Please provide a valid email address"})
        sns = boto3.client("sns")
        sns.subscribe(
            TopicArn=os.environ["SNS_TOPIC_ARN"],
            Protocol="email",
            Endpoint=email,
        )
        return _response(
            200,
            {
                "subscribed": True,
                "email": email,
                "message": "Confirmation email sent via Amazon SNS. Please confirm the link in your inbox.",
            },
        )

    return _response(404, {"error": f"Unsupported route: {route_key or path}"})
