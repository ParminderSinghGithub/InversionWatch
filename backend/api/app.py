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
    level = corridor["risk_level"]
    peak = corridor.get("peak_zone") or corridor["name"]
    inv = float(p["inversion_delta_c"])
    upwind = int(p["upwind_hotspots"])

    if level == "CRITICAL":
        situation = f"Severe super-fog conditions are active near {peak} on {corridor['highway']}, where visibility can collapse abruptly."
        action = "Delay travel if possible. If already driving, use low-beam fog lights, stay in the slow lane, and exit at the next safe stop."
    elif level == "HIGH":
        smoke_note = " with upwind fire smoke thickening the haze" if upwind > 0 else ""
        situation = f"Dense fog and trapped moisture are building near {peak} on {corridor['highway']}{smoke_note}."
        action = "Use low-beam headlights (never high beam in fog), double your following distance, and avoid overtaking."
    elif level == "MODERATE":
        if vis_m < 1500:
            situation = f"Patchy mist is already narrowing sightlines near {peak} along {corridor['highway']}."
            action = "Ease off highway speeds near junctions and toll plazas, keep low beams on, and leave extra braking space."
        elif inv >= 1.5:
            situation = f"Road sightlines near {peak} are open for now, but warm air overhead is trapping cold moisture that can turn into sudden fog pockets."
            action = "Watch low-lying stretches, river bridges, and open fields, and keep your fog lights ready."
        else:
            situation = f"Light winter haze is lingering near {peak} on {corridor['highway']}, with mild trapping."
            action = "Drive with standard caution and watch for localized mist in early-morning hours."
    else:
        situation = f"Air is mixing freely across {corridor['name']}, keeping fog and smoke from settling on the road."
        action = "Normal driving conditions across this route, with standard care near open farmland."

    return f"{situation}\n\n{action}"


def _generate_bedrock_advisory(corridor: Dict) -> Dict:
    ddb = boto3.resource("dynamodb").Table(os.environ["TABLE_NAME"])
    cid = corridor["id"]
    now_epoch = int(time.time())

    item = ddb.get_item(Key={"corridor_id": cid}).get("Item", {})
    cached_text = item.get("advisory_v4_text", "")
    cached_epoch = int(item.get("advisory_v4_epoch", 0))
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
        UpdateExpression="SET advisory_v4_text = :t, advisory_v4_epoch = :e",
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
        cached = read_latest_snapshot(s3, bucket_name)
        if cached and (time.time() - cached.get("generated_epoch", 0)) < 120:
            age_minutes = round((time.time() - cached.get("generated_epoch", time.time())) / 60.0, 1)
            return _response(200, {**cached, "snapshot_age_minutes": max(0.0, age_minutes), "refresh_throttled": True})
        snapshot = run_ingestion(
            firms_map_key=os.environ.get("FIRMS_MAP_KEY", ""),
            bucket_name=bucket_name,
            table_name=os.environ["TABLE_NAME"],
            sns_topic_arn=os.environ.get("SNS_TOPIC_ARN", ""),
        )
        return _response(200, {**snapshot, "snapshot_age_minutes": 0.0, "refresh_throttled": False})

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
