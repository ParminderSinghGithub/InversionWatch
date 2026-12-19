# InversionWatch

**Serverless North India Winter Super-Fog & Smog Early-Warning Engine**  
*Built from scratch for WeMakeDevs × AWS Winter Hacks (Bharat Builds Tour, Dec 17–20, 2026)*  
**Live App:** [https://inversionwatch.amplify.app/](https://inversionwatch.amplify.app/)

> **One-line pitch:** InversionWatch fuses real-time **NASA FIRMS VIIRS 375m** thermal hotspots with **Open-Meteo** boundary-layer atmospheric inversion data on **AWS Serverless** to predict highway **super-fog** and trapped smog pockets **3–6 hours ahead**.

---

## Why InversionWatch?

Every December–January across North India (Yamuna Expressway, Delhi–Meerut, Ludhiana–Chandigarh), cold surface air gets trapped beneath a warmer air layer (**temperature inversion**). When upwind biomass smoke mixes with saturated cold air near the dew point, visibility collapses below 50 meters (**super-fog**), triggering deadly multi-vehicle highway pileups.

Satellite passes have revisit latency and cloud occlusion, while ground stations are sparse. **InversionWatch** solves this by fusing four physics and state layers:

1. **Atmospheric Temperature Inversion ($\Delta T = T_{80\text{m}} - T_{2\text{m}}$):** Detects warm capping layers ($\Delta T > 0$) that trap cold air and particulates near the ground.
2. **Super-Fog Physics:** Combines dew-point depression ($T_{2\text{m}} - T_{d,2\text{m}} < 2^\circ\text{C}$), surface visibility, and wind stagnation ($< 1.5\text{ m/s}$).
3. **Upwind Hotspot Decay:** Weights nearby NASA FIRMS `VIIRS_SNPP_NRT` hotspots by distance decay ($\exp(-d/55)$), wind-direction alignment (upwind vs. downwind), and satellite staleness decay ($\exp(-\text{age}/18\text{h})$).
4. **Alert Hysteresis & Cooldowns:** Tracks per-corridor risk states (`LOW` / `MODERATE` / `HIGH` / `CRITICAL`) in **Amazon DynamoDB** with a 6-point downgrade buffer and 180-minute cooldown so commuters are never spammed by noisy boundary oscillations.

---

## Architecture

```mermaid
flowchart LR
    FIRMS["NASA FIRMS API<br/>(VIIRS_SNPP_NRT)"] -->|"Every 30m / On-Demand"| ING["Ingestor Lambda<br/>(Python 3.12 + Physics)"]
    METEO["Open-Meteo APIs<br/>(Forecast + Air Quality)"] -->|"2m/80m Temp, Td, Vis, Wind, PM2.5"| ING
    EB["Amazon EventBridge<br/>rate(30 minutes)"] --> ING

    ING -->|"GeoJSON Snapshots + Fallback"| S3["Amazon S3<br/>(snapshots/latest.json)"]
    ING -->|"Hysteresis State + Cooldowns"| DDB["Amazon DynamoDB<br/>(CorridorStateTable)"]
    ING -->|"Escalation Alerts"| SNS["Amazon SNS<br/>(Email Topic)"]
    ING -.->|"Structured JSON Logs"| CW["Amazon CloudWatch"]

    UI["React + TypeScript + MapLibre<br/>(AWS Amplify Hosting)"] -->|"HTTPS REST"| APIGW["Amazon API Gateway<br/>(HTTP API)"]
    APIGW --> API["API Lambda<br/>(/corridors, /refresh, /advisory, /subscribe)"]
    API --> S3
    API --> DDB
    API --> SNS
    API -->|"Grounded Route Brief"| BEDROCK["Amazon Bedrock<br/>(Amazon Nova Micro)"]
```

---

## Repository Structure

```text
InversionWatch/
├── template.yaml                  # AWS SAM template (S3, DDB, Lambdas, HTTP API, EventBridge, SNS)
├── samconfig.toml                 # SAM deployment config (ap-southeast-2)
├── amplify.yml                    # AWS Amplify monorepo build spec
├── backend/
│   ├── shared/
│   │   ├── corridors.py           # 3 preset North India corridors + bounding box
│   │   ├── physics.py             # Inversion, super-fog, upwind decay & hysteresis engine
│   │   ├── sources.py             # NASA FIRMS CSV + Open-Meteo Forecast/AQ fetchers
│   │   └── pipeline.py            # Shared ingestion pipeline + S3 snapshot fallback
│   ├── ingestor/app.py            # EventBridge-scheduled ingestion Lambda
│   ├── api/app.py                 # HTTP API Lambda (/corridors, /refresh, /advisory, /subscribe)
│   └── tests/
│       ├── test_physics.py        # Atmospheric physics & hysteresis unit tests
│       └── test_resilience.py     # Oscillation spam & upstream outage S3 fallback tests
└── frontend/
    ├── src/
    │   ├── App.tsx                # 1-screen command center + 3 one-click corridor presets
    │   ├── api.ts                 # Typed API client
    │   └── components/
    │       ├── MapView.tsx        # MapLibre GL JS dark map + FIRMS hotspot popups
    │       ├── RiskPanel.tsx      # 4 physics cards, staleness badge, grounded advisory
    │       └── AlertModal.tsx     # Amazon SNS email subscription flow
    └── package.json
```

---

## Quick Start & Deployment

### 1. Run Backend Tests Locally
```bash
python -m unittest discover -s backend/tests -v
```

### 2. Deploy Serverless Backend (AWS SAM)
```bash
sam build
sam deploy --parameter-overrides FirmsMapKey=YOUR_NASA_FIRMS_MAP_KEY
```

### 3. Run Frontend Locally
```bash
cd frontend
npm install
npm run dev
```

---

## License
[MIT](LICENSE)
