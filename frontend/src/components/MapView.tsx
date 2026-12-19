import { useEffect, useRef, useState } from "react";
import maplibregl from "maplibre-gl";
import { Eye, EyeOff, Maximize2 } from "lucide-react";
import type { CorridorData, Hotspot, RiskLevel } from "../types";
import { LEVELS, RISK } from "../lib/risk";

export interface UserMapPoint {
  lat: number;
  lon: number;
  nearestPoint?: [number, number];
}

interface MapViewProps {
  corridors: CorridorData[];
  hotspots: Hotspot[];
  selectedId: string | null;
  userPoint: UserMapPoint | null;
  onSelect: (id: string) => void;
}

const STYLE_URL = "https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json";
const LEGEND_INFO: Record<RiskLevel, string> = {
  LOW: "Score 0–29: Clear sightlines (3+ km). Normal driving.",
  MODERATE: "Score 30–54: Haze or early mist trapped near road. Watch low stretches.",
  HIGH: "Score 55–74: Thick fog (< 1 km) or heavy smoke. Slow down.",
  CRITICAL: "Score 75–100: Zero-visibility super-fog danger. Avoid travel.",
};

const EMPTY: GeoJSON.FeatureCollection = { type: "FeatureCollection", features: [] };

type LngLat = [number, number];

/** The point halfway along a polyline, so the badge always sits on the road. */
function midAlong(coords: LngLat[]): LngLat {
  if (coords.length === 1) return coords[0];
  const seg = coords.slice(1).map((c, i) => Math.hypot(c[0] - coords[i][0], c[1] - coords[i][1]));
  let half = seg.reduce((a, b) => a + b, 0) / 2;
  for (let i = 0; i < seg.length; i++) {
    if (half <= seg[i]) {
      const t = seg[i] ? half / seg[i] : 0;
      return [coords[i][0] + (coords[i + 1][0] - coords[i][0]) * t, coords[i][1] + (coords[i + 1][1] - coords[i][1]) * t];
    }
    half -= seg[i];
  }
  return coords[coords.length - 1];
}

function boundsOf(list: CorridorData[]): maplibregl.LngLatBounds | null {
  const b = new maplibregl.LngLatBounds();
  let n = 0;
  list.forEach((c) =>
    c.coordinates.forEach((pt) => {
      b.extend(pt as LngLat);
      n++;
    })
  );
  return n >= 2 ? b : null;
}

function popupContent(p: Record<string, unknown>): HTMLElement {
  const root = document.createElement("div");
  const title = document.createElement("strong");
  title.textContent = "Fire hotspot (NASA FIRMS)";
  root.appendChild(title);
  const rows: [string, string][] = [
    ["Fire power", `${p.frp} MW`],
    ["Brightness", `${p.bright_ti4} K`],
    ["Confidence", String(p.confidence)],
    ["Detected", `${Math.round(Number(p.age_hours) * 10) / 10} h ago`],
  ];
  rows.forEach(([k, v]) => {
    const line = document.createElement("div");
    const key = document.createElement("span");
    key.textContent = `${k}: `;
    line.appendChild(key);
    line.appendChild(document.createTextNode(v));
    root.appendChild(line);
  });
  return root;
}

export function MapView({ corridors, hotspots, selectedId, userPoint, onSelect }: MapViewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markersRef = useRef(new Map<string, { marker: maplibregl.Marker; btn: HTMLButtonElement }>());
  const readyRef = useRef(false);
  const corridorsRef = useRef(corridors);
  const selectedRef = useRef(selectedId);
  const onSelectRef = useRef(onSelect);
  const hoverRef = useRef<string | null>(null);

  const [ready, setReady] = useState(false);
  const [mapFailed, setMapFailed] = useState(false);
  const [showFires, setShowFires] = useState(true);

  corridorsRef.current = corridors;
  selectedRef.current = selectedId;
  onSelectRef.current = onSelect;

  function fitSelected(duration = 700) {
    const map = mapRef.current;
    if (!map) return;
    const c = corridorsRef.current.find((x) => x.id === selectedRef.current);
    const b = c ? boundsOf([c]) : null;
    if (b) map.fitBounds(b, { padding: { top: 70, bottom: 70, left: 70, right: 70 }, maxZoom: 9, duration });
  }

  function fitAll() {
    const map = mapRef.current;
    const b = boundsOf(corridorsRef.current);
    if (map && b) map.fitBounds(b, { padding: 60, maxZoom: 8, duration: 700 });
  }

  /* one-time map setup */
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const markers = markersRef.current;

    let map: maplibregl.Map;
    try {
      map = new maplibregl.Map({
        container: containerRef.current,
        style: STYLE_URL,
        center: [77.2, 29.0],
        zoom: 5.8,
        attributionControl: false,
        dragRotate: false,
      });
    } catch {
      setMapFailed(true);
      return;
    }
    map.touchZoomRotate.disableRotation();
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-left");
    map.addControl(new maplibregl.AttributionControl({ compact: true }), "bottom-right");

    map.on("error", () => {
      if (!readyRef.current) setMapFailed(true);
    });

    map.on("load", () => {
      map.addSource("corridors", { type: "geojson", data: EMPTY });
      map.addSource("hotspots", { type: "geojson", data: EMPTY });
      map.addSource("userloc", { type: "geojson", data: EMPTY });

      const selectedExpr: maplibregl.ExpressionSpecification = ["==", ["get", "selected"], true];

      map.addLayer({
        id: "corridors-casing",
        type: "line",
        source: "corridors",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": "#ffffff",
          "line-width": ["interpolate", ["linear"], ["zoom"], 5, ["case", selectedExpr, 9, 6.5], 9, ["case", selectedExpr, 13, 10]],
          "line-opacity": 0.95,
        },
      });
      map.addLayer({
        id: "corridors-halo",
        type: "line",
        source: "corridors",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": ["get", "color"],
          "line-width": ["case", selectedExpr, 22, 0],
          "line-blur": 8,
          "line-opacity": 0.35,
        },
      });
      map.addLayer({
        id: "corridors-line",
        type: "line",
        source: "corridors",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": ["get", "color"],
          "line-width": ["interpolate", ["linear"], ["zoom"], 5, ["case", selectedExpr, 5.5, 3.5], 9, ["case", selectedExpr, 8, 5.5]],
        },
      });
      map.addLayer({
        id: "corridors-hit",
        type: "line",
        source: "corridors",
        paint: { "line-color": "#000", "line-width": 22, "line-opacity": 0 },
      });
      map.addLayer({
        id: "user-link",
        type: "line",
        source: "userloc",
        filter: ["==", ["get", "kind"], "link"],
        paint: {
          "line-color": "#2563EB",
          "line-width": 2.5,
          "line-dasharray": [2, 2],
          "line-opacity": 0.85,
        },
      });
      map.addLayer({
        id: "user-nearest",
        type: "circle",
        source: "userloc",
        filter: ["==", ["get", "kind"], "nearest"],
        paint: {
          "circle-radius": 7,
          "circle-color": "#ffffff",
          "circle-stroke-color": "#2563EB",
          "circle-stroke-width": 3,
        },
      });
      map.addLayer({
        id: "user-halo",
        type: "circle",
        source: "userloc",
        filter: ["==", ["get", "kind"], "user"],
        paint: {
          "circle-radius": 16,
          "circle-color": "#3B82F6",
          "circle-opacity": 0.24,
        },
      });
      map.addLayer({
        id: "user-dot",
        type: "circle",
        source: "userloc",
        filter: ["==", ["get", "kind"], "user"],
        paint: {
          "circle-radius": 7,
          "circle-color": "#2563EB",
          "circle-stroke-color": "#ffffff",
          "circle-stroke-width": 2.5,
        },
      });
      map.addLayer({
        id: "hotspots-halo",
        type: "circle",
        source: "hotspots",
        paint: {
          "circle-radius": ["interpolate", ["linear"], ["get", "frp"], 1, 9, 30, 16, 100, 24],
          "circle-color": "#E5572B",
          "circle-opacity": 0.2,
          "circle-blur": 0.8,
        },
      });
      map.addLayer({
        id: "hotspots-core",
        type: "circle",
        source: "hotspots",
        paint: {
          "circle-radius": ["interpolate", ["linear"], ["get", "frp"], 1, 3, 30, 5.5, 100, 8],
          "circle-color": "#F0693F",
          "circle-stroke-color": "#ffffff",
          "circle-stroke-width": 1.4,
          "circle-opacity": 0.95,
        },
      });

      map.on("click", "corridors-hit", (e) => {
        const id = e.features?.[0]?.properties?.id as string | undefined;
        if (!id) return;
        onSelectRef.current(id);
        if (id === selectedRef.current) fitSelected();
      });
      map.on("mousemove", "corridors-hit", (e) => {
        map.getCanvas().style.cursor = "pointer";
        const id = (e.features?.[0]?.properties?.id as string | undefined) ?? null;
        if (id !== hoverRef.current) {
          hoverRef.current = id;
          const el = id ? markers.get(id)?.btn : null;
          markers.forEach((m) => m.btn.classList.remove("ring-hover"));
          el?.classList.add("ring-hover");
        }
      });
      map.on("mouseleave", "corridors-hit", () => {
        map.getCanvas().style.cursor = "";
        hoverRef.current = null;
        markers.forEach((m) => m.btn.classList.remove("ring-hover"));
      });

      map.on("mouseenter", "hotspots-core", () => (map.getCanvas().style.cursor = "pointer"));
      map.on("mouseleave", "hotspots-core", () => (map.getCanvas().style.cursor = ""));
      map.on("click", "hotspots-core", (e) => {
        const f = e.features?.[0];
        if (!f || f.geometry.type !== "Point") return;
        new maplibregl.Popup({ closeButton: false, offset: 10, className: "iw-popup" })
          .setLngLat(f.geometry.coordinates as LngLat)
          .setDOMContent(popupContent(f.properties || {}))
          .addTo(map);
      });

      readyRef.current = true;
      setReady(true);
    });

    mapRef.current = map;
    return () => {
      readyRef.current = false;
      markers.forEach((m) => m.marker.remove());
      markers.clear();
      map.remove();
      mapRef.current = null;
    };
  }, []);

  /* data, badges */
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;

    (map.getSource("corridors") as maplibregl.GeoJSONSource | undefined)?.setData({
      type: "FeatureCollection",
      features: corridors.map((c) => ({
        type: "Feature",
        properties: { id: c.id, color: RISK[c.risk_level].fill, selected: c.id === selectedId },
        geometry: { type: "LineString", coordinates: c.coordinates },
      })),
    });
    (map.getSource("hotspots") as maplibregl.GeoJSONSource | undefined)?.setData({
      type: "FeatureCollection",
      features: hotspots.map((h) => ({
        type: "Feature",
        properties: { frp: h.frp, bright_ti4: h.bright_ti4, confidence: h.confidence, age_hours: h.age_hours },
        geometry: { type: "Point", coordinates: [h.lon, h.lat] },
      })),
    });

    const markers = markersRef.current;
    const live = new Set(corridors.map((c) => c.id));
    markers.forEach((m, id) => {
      if (!live.has(id)) {
        m.marker.remove();
        markers.delete(id);
      }
    });

    corridors.forEach((c) => {
      if (c.coordinates.length < 2) return;
      const tone = RISK[c.risk_level];
      let entry = markers.get(c.id);
      if (!entry) {
        const wrap = document.createElement("div");
        wrap.className = "iw-marker-wrap";
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "iw-marker";
        btn.addEventListener("click", () => {
          onSelectRef.current(c.id);
          if (c.id === selectedRef.current) fitSelected();
        });
        wrap.appendChild(btn);
        const marker = new maplibregl.Marker({ element: wrap, anchor: "center" })
          .setLngLat(midAlong(c.coordinates as LngLat[]))
          .addTo(map);
        entry = { marker, btn };
        markers.set(c.id, entry);
      }
      entry.marker.setLngLat(midAlong(c.coordinates as LngLat[]));
      const { btn } = entry;
      btn.style.setProperty("--tone", tone.fill);
      btn.style.setProperty("--on", tone.on);
      btn.dataset.selected = String(c.id === selectedId);
      btn.setAttribute("aria-label", `${c.name}, ${tone.label} risk, score ${c.risk_score}`);
      btn.innerHTML = "";
      const score = document.createElement("span");
      score.className = "iw-marker__score";
      score.textContent = String(c.risk_score);
      const code = document.createElement("span");
      code.className = "iw-marker__code";
      code.textContent = c.highway;
      btn.append(score, code);
      entry.marker.getElement().style.zIndex = c.id === selectedId ? "5" : "1";
    });
  }, [corridors, hotspots, selectedId, ready]);

  /* camera follows selection (and the first load) */
  const hasData = corridors.length > 0;
  useEffect(() => {
    if (ready && hasData && selectedId) fitSelected();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, hasData, selectedId]);

  /* fire layer toggle */
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    const v = showFires ? "visible" : "none";
    map.setLayoutProperty("hotspots-halo", "visibility", v);
    map.setLayoutProperty("hotspots-core", "visibility", v);
  }, [showFires, ready]);

  /* user live location blue dot + nearest highway highlight */
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    const src = map.getSource("userloc") as maplibregl.GeoJSONSource | undefined;
    if (!src) return;
    if (!userPoint) {
      src.setData(EMPTY);
      return;
    }
    const features: GeoJSON.Feature[] = [
      {
        type: "Feature",
        properties: { kind: "user" },
        geometry: { type: "Point", coordinates: [userPoint.lon, userPoint.lat] },
      },
    ];
    if (userPoint.nearestPoint) {
      features.push(
        {
          type: "Feature",
          properties: { kind: "nearest" },
          geometry: { type: "Point", coordinates: userPoint.nearestPoint },
        },
        {
          type: "Feature",
          properties: { kind: "link" },
          geometry: {
            type: "LineString",
            coordinates: [[userPoint.lon, userPoint.lat], userPoint.nearestPoint],
          },
        }
      );
      const b = new maplibregl.LngLatBounds();
      b.extend([userPoint.lon, userPoint.lat]);
      b.extend(userPoint.nearestPoint);
      map.fitBounds(b, { padding: 90, maxZoom: 10.5, duration: 750 });
    } else {
      map.flyTo({ center: [userPoint.lon, userPoint.lat], zoom: 9.5, duration: 750 });
    }
    src.setData({ type: "FeatureCollection", features });
  }, [userPoint, ready]);

  return (
    <div className="absolute inset-0 bg-fog-100">
      {/* MapLibre's stylesheet forces position:relative on its container, so the wrapper owns the sizing. */}
      <div className="absolute inset-0">
        <div ref={containerRef} className="h-full w-full" />
      </div>

      {mapFailed && (
        <div className="pointer-events-none absolute inset-x-0 top-14 mx-auto w-fit max-w-[80%] rounded-lg bg-white px-3 py-2 text-center text-[12px] text-fog-700 shadow">
          The map couldn&rsquo;t start. Your browser may have WebGL turned off. The highway list and readings still work.
        </div>
      )}

      <div className="absolute right-3 top-3 flex gap-1.5">
        <button
          type="button"
          onClick={fitAll}
          className="flex h-9 items-center gap-1.5 rounded-lg bg-white px-3 text-[12px] font-medium shadow-[0_0_0_1px_var(--color-fog-200),0_4px_12px_rgba(14,26,35,0.1)] transition-colors hover:bg-fog-50"
        >
          <Maximize2 className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Reset view</span>
          <span className="sm:hidden">All</span>
        </button>
        <button
          type="button"
          aria-pressed={showFires}
          onClick={() => setShowFires((v) => !v)}
          className="flex h-9 items-center gap-1.5 rounded-lg bg-white px-3 text-[12px] font-medium shadow-[0_0_0_1px_var(--color-fog-200),0_4px_12px_rgba(14,26,35,0.1)] transition-colors hover:bg-fog-50"
        >
          {showFires ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
          NASA Fires ({hotspots.length})
        </button>
      </div>

      <div className="pointer-events-auto absolute bottom-3 left-3 max-w-[calc(100%-1.5rem)] rounded-xl bg-white/95 px-3 py-2 text-[11px] sm:px-3.5 sm:py-2.5 sm:text-[12px] shadow-[0_0_0_1px_var(--color-fog-200),0_6px_18px_rgba(14,26,35,0.1)] backdrop-blur">
        <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1">
          {LEVELS.map((lvl: RiskLevel) => (
            <span
              key={lvl}
              tabIndex={0}
              className="group relative flex cursor-help items-center gap-1.5 text-fog-700"
            >
              <span className="h-1.5 w-5 rounded-full" style={{ background: RISK[lvl].fill }} />
              <span className="underline decoration-fog-300 decoration-dotted underline-offset-2">
                {RISK[lvl].label}
              </span>
              <span className="pointer-events-none absolute bottom-full left-0 z-30 mb-2 hidden w-56 rounded-lg bg-slate-950 px-2.5 py-1.5 text-[11px] leading-snug text-white shadow-xl group-hover:block group-focus:block">
                {LEGEND_INFO[lvl]}
              </span>
            </span>
          ))}
          <span
            tabIndex={0}
            className="group relative flex cursor-help items-center gap-1.5 text-fog-700"
          >
            <span className="h-2.5 w-2.5 rounded-full border-2 border-white bg-[#F0693F] shadow-[0_0_0_1px_#E5572B]" />
            <span className="underline decoration-fog-300 decoration-dotted underline-offset-2">
              Active Fire (Smoke)
            </span>
            <span className="pointer-events-none absolute bottom-full right-0 z-30 mb-2 hidden w-56 rounded-lg bg-slate-950 px-2.5 py-1.5 text-[11px] leading-snug text-white shadow-xl group-hover:block group-focus:block">
              NASA satellite fire detection blowing smoke toward nearby highways.
            </span>
          </span>
        </div>
      </div>
    </div>
  );
}
