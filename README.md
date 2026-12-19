# InversionWatch

**Serverless North India Winter Super-Fog & Smog Early-Warning Engine**  
*Built 100% from scratch for WeMakeDevs × AWS Winter Hacks (Bharat Builds Tour, Dec 17–20, 2026)*

[![Live App](https://img.shields.io/badge/Live%20App-AWS%20Amplify-FF9900?style=flat-square&logo=amazonaws)](https://inversionwatch.amplify.app/)
[![Backend](https://img.shields.io/badge/AWS%20SAM-Serverless%20Python%203.12-232F3E?style=flat-square&logo=awslambda)](template.yaml)
[![License: MIT](https://img.shields.io/badge/License-MIT-10B981?style=flat-square)](LICENSE)

* **Live Deployed App:** [https://inversionwatch.amplify.app/](https://inversionwatch.amplify.app/)
* **Live API Endpoint (`/corridors`):** [https://rgqip70ds6.execute-api.ap-southeast-2.amazonaws.com/corridors](https://rgqip70ds6.execute-api.ap-southeast-2.amazonaws.com/corridors)
* **Demo Video:** *(Add YouTube <3-min link before submission)*

---

## 1. The Problem & Why Existing Tools Fail

Every December–January across North India's expressways, cold surface air gets trapped beneath a warmer upper air layer (**nocturnal/winter temperature inversion**). When moisture-saturated cold air mixes with smoke from upwind fires and vehicle exhaust, visibility collapses below 50 meters (**super-fog**), causing deadly multi-vehicle highway pileups.

### "The Hard Part" (Core Engineering Challenges)
1. **Satellite Revisit Latency & Occlusion:** Polar-orbiting thermal satellites (**NASA FIRMS VIIRS 375m**) pass intermittently and can be occluded by thick fog or cloud cover.
2. **Sparse Ground Stations:** Rural highway stretches between major cities lack dense ground AQI/visibility sensors.
3. **Localized Fog Pockets:** A 250–300 km corridor (e.g., Agra–Lucknow or Delhi–Chandigarh) does not have uniform weather—one river crossing can be dense fog while the midpoint is clear.
4. **Noisy Alert Oscillation:** Threshold-based alerting spams commuters whenever a risk score oscillates around a boundary (e.g., `54 → 56 → 53 → 57`).

**InversionWatch** solves all four by fusing real-time **NASA FIRMS `VIIRS_SNPP_NRT`** thermal hotspots with **Open-Meteo** boundary-layer meteorology (`2m` & `80m` temperatures, dew point, visibility, wind vector, `PM2.5`) across **21 road zones (Start · Mid · End of 7 major highways)** plus **exact vehicle GPS checks**, backed by **DynamoDB hysteresis** and **S3 fallback snapshots**.

---

## 2. AWS Serverless Architecture

```mermaid
flowchart LR
    FIRMS["NASA FIRMS API<br/>(VIIRS_SNPP_NRT 375m)"] -->|"Every 30m / On-Demand"| ING["Ingestor Lambda<br/>(Python 3.12 · Parallel 21-Zone Physics)"]
    METEO["Open-Meteo APIs<br/>(Forecast + Air Quality)"] -->|"Batch Coords: T2m, T80m, Td, Vis, Wind, PM2.5"| ING
    EB["Amazon EventBridge<br/>rate(30 minutes)"] --> ING

    ING -->|"GeoJSON Snapshots + 7d Archive"| S3["Amazon S3<br/>(snapshots/latest.json)"]
    ING -->|"Hysteresis State + Cooldowns"| DDB["Amazon DynamoDB<br/>(CorridorStateTable)"]
    ING -->|"Danger/Severe Escalations"| SNS["Amazon SNS<br/>(Email Topic)"]
    ING -.->|"Structured JSON Logs"| CW["Amazon CloudWatch"]

    UI["React + TypeScript + MapLibre<br/>(AWS Amplify Hosting)"] -->|"HTTPS REST"| APIGW["Amazon API Gateway<br/>(HTTP API v2)"]
    APIGW --> API["API Lambda<br/>(/corridors, /refresh, /advisory, /check-location, /subscribe)"]
    API --> S3
    API --> DDB
    API --> SNS
    API -->|"Converse API + Physics Advisor Fallback"| BEDROCK["Amazon Bedrock<br/>(Nova Micro)"]
```

### AWS Services Used (`ap-southeast-2`)
| Service | Resource / Role | Why It Was Chosen |
| :--- | :--- | :--- |
| **AWS Amplify Hosting** | `inversionwatch.amplify.app` | Auto-deploys the React + MapLibre frontend from `main` over HTTPS (required for browser GPS). |
| **Amazon API Gateway** | `HttpApi` (`rgqip70ds6`) | Low-cost HTTP API v2 with built-in CORS routing for 5 endpoints. |
| **AWS Lambda (×2)** | `IngestorFunction`, `ApiFunction` | Python 3.12 serverless compute with zero idle cost and parallel `ThreadPoolExecutor` fetching. |
| **Amazon EventBridge** | `ScheduledIngestion` (`rate(30 minutes)`) | Autonomous background telemetry ingestion and alert evaluation. |
| **Amazon S3** | `SnapshotBucket` | Stores `snapshots/latest.json` + timestamped archives (7-day lifecycle); guarantees zero-downtime fallback if upstream APIs fail. |
| **Amazon DynamoDB** | `CorridorStateTable` (`PAY_PER_REQUEST`) | Persists per-corridor hysteresis state, 180-min alert cooldown epochs, and 30-min cached route advisories. |
| **Amazon SNS** | `AlertTopic` | Frictionless email subscriptions with automatic 1-click unsubscribe links. |
| **Amazon CloudWatch** | Structured JSON Logs | Emits machine-readable events (`ingestion_complete`, `firms_fallback`, `openmeteo_fallback`) for live debugging. |
| **Amazon Bedrock** | `apac.amazon.nova-micro-v1:0` | Integrated via `Converse` API with an automatic deterministic `physics-grounded-advisor` fallback when account-level model access is gated. |

---

## 3. Core Engineering Depth (Physics & State Engine)

All atmospheric math lives in [backend/shared/physics.py](backend/shared/physics.py) and is evaluated across **Start · Mid · End** of each highway in [backend/shared/pipeline.py](backend/shared/pipeline.py):

### A. Composite Risk Score (`0–100`)
$$\text{Risk} = 0.45 \cdot S_{\text{superfog}} + 0.25 \cdot S_{\text{inversion}} + 0.15 \cdot S_{\text{upwind}} + 0.15 \cdot S_{\text{PM2.5}}$$

1. **Super-Fog Physics (`45%` weight):**
   * **Visibility (`55%`):** Piecewise curve (`≤ 150 m → 100`, `1,000 m → 60`, `≥ 4,500 m → 0`).
   * **Dew-Point Depression (`30%`):** $D = T_{2\text{m}} - T_{d,2\text{m}}$ (`≤ 0.5°C → 100`, `≥ 5.0°C → 0`).
   * **Wind Stagnation (`15%`):** Calm winds (`≤ 0.5 m/s → 100`, `≥ 5.0 m/s → 0`) prevent fog dispersion.
2. **Temperature Inversion Trap (`25%` weight):**
   * $\Delta T = T_{80\text{m}} - T_{2\text{m}}$. Positive $\Delta T$ indicates a warm capping layer trapping cold air & smoke (`≤ -1°C → 0`, `0°C → 20`, `≥ +4°C → 100`).
3. **Upwind FIRMS Decay (`15%` weight):**
   * Filters NASA FIRMS `VIIRS_SNPP_NRT` hotspots within `150 km` and weights each by:
     * **Wind Alignment:** Upwind sector (`cos(bearing - wind_from) > 0`) receives up to `1.0×` weight vs. `0.15×` downwind.
     * **Distance Decay:** $\exp(-d / 55\text{ km})$.
     * **Staleness Decay:** $\exp(-\text{age\_hours} / 18\text{ h})$ to handle satellite revisit latency.
4. **Trapped $\text{PM}_{2.5}$ (`15%` weight):** Maps `0–300 µg/m³` linearly to `0–100`.

### B. Highway Mapping & Multi-Zone Coverage
* **7 Monitored North India Corridors:** *Delhi–Agra (Yamuna Expy)*, *Ludhiana–Chandigarh (NH-5)*, *Delhi–Meerut (NE-3)*, *Delhi–Chandigarh (NH-44)*, *Agra–Lucknow Expy*, *Delhi–Jaipur (NH-48)*, and *Amritsar–Jalandhar (NH-3)*.
* **OSRM Road-Snapped Geometries:** Stored statically in [highway_routes.json](backend/shared/highway_routes.json) (5–33 real driving waypoints per corridor) for zero-latency, Google-Maps-accurate rendering.
* **Worst-Pocket Aggregation:** Each highway reports its **current hour** conditions from its **worst of 3 sampled zones** (Start, Mid, End), while surfacing a **6-hour forward outlook** (`cur_idx + 1` to `cur_idx + 6`).

### C. Alert Hysteresis & Cooldowns
* **Risk Tiers:** `Safe` (`LOW`, `<30`), `Caution` (`MODERATE`, `30–54`), `Danger` (`HIGH`, `55–74`), `Severe` (`CRITICAL`, `≥75`).
* **Anti-Oscillation Buffer:** Upgrades trigger immediately; downgrades require dropping **`6.0` points below** the threshold (`HYSTERESIS_BUFFER = 6.0`).
* **Cooldown:** An **Amazon SNS** email fires only on upward escalation into `Danger`/`Severe` **and** after `180 minutes` since the previous alert.

---

## 4. API Reference

| Method & Path | Purpose |
| :--- | :--- |
| `GET /corridors` | Returns latest S3 snapshot (`7` corridors, `3` segments each, `forecast_6h`, `hotspots`, and `snapshot_age_minutes`). |
| `POST /refresh` | Triggers parallel live ingestion across NASA FIRMS + 21 Open-Meteo zones and updates S3 + DynamoDB. |
| `POST /check-location` | Accepts `{"lat", "lon"}` and evaluates live fog, air-trap, and upwind fire risk for the exact GPS spot + nearest highway. |
| `POST /advisory` | Accepts `{"corridor_id"}` and returns a 30-min DynamoDB-cached route brief (Bedrock `Converse` or `physics-grounded-advisor`). |
| `POST /subscribe` | Accepts `{"email"}` and subscribes the user to `AlertTopic` via Amazon SNS. |

---

## 5. Historical Backtest: 16 Dec 2025 Mathura Pile-Up

To test whether InversionWatch flags real super-fog setups *even when raw weather visibility models miss them*, we replayed [backend/scripts/backtest_mathura_2025.py](backend/scripts/backtest_mathura_2025.py) against Open-Meteo historical forecast & air-quality archives for **Mathura (`27.6120, 77.7450`) on 16 Dec 2025** (morning of the Yamuna Expressway pile-up):

| Time (IST) | T2m | T80m | Inversion ($\Delta T$) | Dew Gap ($T-T_d$) | NWP Model Vis | PM2.5 | Score | Tier |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `04:00` | `9.9°C` | `16.0°C` | **`+6.1°C`** | **`1.5°C`** | `8,660 m` *(blind)* | `83.6` | `44.0` | **Caution** |
| `05:00` | `9.3°C` | `16.1°C` | **`+6.8°C`** | **`1.3°C`** | `8,660 m` *(blind)* | `88.5` | `44.9` | **Caution** |
| `06:00` | `8.8°C` | `15.6°C` | **`+6.8°C`** | **`1.2°C`** | `8,660 m` *(blind)* | `88.0` | `45.1` | **Caution** |
| `07:00` | `9.0°C` | `15.5°C` | **`+6.5°C`** | **`1.2°C`** | `8,660 m` *(blind)* | `89.9` | `45.2` | **Caution** |

**Key takeaway:** Raw NWP `visibility` reported `8.66 km` through sunrise, missing the shallow fog—while InversionWatch's boundary-layer fusion (`+6.8°C` inversion + `1.2°C` dew-point saturation + trapped PM2.5) flagged **Caution** continuously from `00:00–08:00 IST`.

---

## 6. Verification & Resilience Testing

Run the full backend unit & chaos test suite locally (zero external pip dependencies required):
```bash
python -m unittest discover -s backend/tests -v
```
* **[test_physics.py](backend/tests/test_physics.py):** Verifies corridor loading, inversion gradients, super-fog saturation, upwind vs. downwind FIRMS decay, and hysteresis cooldowns.
* **[test_resilience.py](backend/tests/test_resilience.py):**
  * **Oscillation Spam Simulation:** Feeds 6 noisy boundary crossings around `55` and verifies only **1** alert fires.
  * **Upstream Outage Chaos Test:** Simulates simultaneous `TimeoutError` from NASA FIRMS and `ConnectionError` from Open-Meteo, verifying `run_ingestion()` recovers cleanly from S3 `snapshots/latest.json` with `stale: True`.

---

## 7. Repository Structure & Deployment

```text
InversionWatch/
├── template.yaml                  # AWS SAM template (S3, DynamoDB, 2 Lambdas, HTTP API, EventBridge, SNS)
├── samconfig.toml                 # SAM deployment config (ap-southeast-2)
├── amplify.yml                    # AWS Amplify monorepo build spec
├── backend/
│   ├── shared/
│   │   ├── corridors.py           # 7 North India corridors & segment definitions
│   │   ├── highway_routes.json    # OSRM road-snapped highway geometries
│   │   ├── physics.py             # Inversion, super-fog, upwind decay & hysteresis engine
│   │   ├── sources.py             # NASA FIRMS CSV + batch Open-Meteo Forecast/AQ fetchers
│   │   └── pipeline.py            # Parallel 21-zone ingestion + S3 fallback + SNS alerts
│   ├── ingestor/app.py            # EventBridge Lambda handler
│   ├── api/app.py                 # HTTP API Lambda handler
│   └── tests/                     # Physics & resilience chaos tests (7 tests)
└── frontend/
    ├── index.html                 # App shell
    └── src/
        ├── App.tsx                # 2-section snap-scroll layout + orbital highway cards
        ├── api.ts                 # Typed REST client
        └── components/
            ├── HeroSection.tsx    # Overview, animated fog ribbons & 3-card explainer
            ├── MapView.tsx        # MapLibre GL map, road lines, GPS blue dot & legend tooltips
            ├── HighwayModal.tsx   # Driver verdict, 3 stretches, 6h outlook & route advice
            ├── LocationModal.tsx  # Live GPS check vs. nearest highway comparison
            ├── ForecastStrip.tsx  # Interactive 6-hour visibility & air-trap bar chart
            └── AlertModal.tsx     # Amazon SNS email subscription modal
```

### Deploy Locally / To Your Own AWS Account
```bash
# 1. Deploy Serverless Backend (requires AWS CLI + SAM CLI + free NASA FIRMS MAP_KEY)
sam build
sam deploy --parameter-overrides FirmsMapKey=YOUR_NASA_FIRMS_MAP_KEY

# 2. Run Frontend Locally
cd frontend
npm install
npm run dev
```

---

## 8. Limitations, Tradeoffs & Credits

### Honest Limitations & Engineering Tradeoffs
* **Heuristic Weights & Modeled Visibility:** Risk weights (`45/25/15/15`) are domain heuristics, and Open-Meteo `visibility` is an NWP model output rather than roadside transmissometer hardware (as shown in the Dec 16 Mathura backtest). Calibrating thresholds against historical highway visibility logs is the next step.
* **Amazon Bedrock Account Gate:** On a new AWS Free Account Plan, `bedrock-runtime:Converse` currently returns `ValidationException: Operation not allowed` (`NOT_AUTHORIZED`). `ApiFunction` tries Bedrock first and falls back to `physics-grounded-advisor` so route advice stays 100% available.
* **IAM & Secret Tradeoffs:** `template.yaml` uses `Resource: "*"` on `bedrock:InvokeModel`/`Converse` and passes `FirmsMapKey` as a `NoEcho` CloudFormation parameter into Lambda environment variables for 3-day hackathon velocity; production hardening would move `FirmsMapKey` to AWS Secrets Manager and scope Bedrock ARNs.
* **Rate-Limit Protection:** `HttpApi` enforces `ThrottlingRateLimit: 10` (`Burst: 20`) and `POST /refresh` returns the cached S3 snapshot if refreshed within 120 seconds.

### Data, Open-Source & AI Tool Credits
* **Satellite & Weather Data:** [NASA FIRMS](https://firms.modaps.eosdis.nasa.gov/) (`VIIRS_SNPP_NRT`), [Open-Meteo](https://open-meteo.com/) (Weather Forecast, Historical Forecast & Air Quality APIs).
* **Routing & Maps:** [OSRM](https://project-osrm.org/) (highway geometry snapping), [MapLibre GL JS](https://maplibre.org/) (BSD-3-Clause), and [CARTO Voyager](https://carto.com/basemaps/) / [OpenStreetMap](https://www.openstreetmap.org/copyright) basemap tiles.
* **AI Coding Tools Used:** Problem formulation, atmospheric physics design, UX direction, AWS deployment, and verification were led by the author, with Google Antigravity (Gemini) and Claude used as AI pair-programming assistants for scaffolding, UI iteration, and documentation review.

---

## 9. License
[MIT](LICENSE)
