import { useEffect, useRef } from "react";
import maplibregl from "maplibre-gl";
import type { CorridorData, Hotspot, RiskLevel } from "../types";

interface MapViewProps {
  corridors: CorridorData[];
  hotspots: Hotspot[];
  selectedId: string;
  onSelectCorridor: (id: string) => void;
}

const RISK_HEX: Record<RiskLevel, string> = {
  LOW: "#10b981",
  MODERATE: "#f59e0b",
  HIGH: "#f97316",
  CRITICAL: "#ef4444",
};

const CARTO_DARK_STYLE =
  "https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json";

export function MapView({
  corridors,
  hotspots,
  selectedId,
  onSelectCorridor,
}: MapViewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const readyRef = useRef(false);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: CARTO_DARK_STYLE,
      center: [77.3, 28.9],
      zoom: 6.2,
      attributionControl: false,
    });

    map.addControl(new maplibregl.NavigationControl(), "top-left");

    map.on("load", () => {
      map.addSource("corridors", {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });

      map.addSource("endpoints", {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });

      map.addSource("hotspots", {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });

      map.addLayer({
        id: "corridors-glow",
        type: "line",
        source: "corridors",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": ["get", "color"],
          "line-width": ["case", ["==", ["get", "selected"], true], 14, 0],
          "line-opacity": 0.28,
        },
      });

      map.addLayer({
        id: "corridors-line",
        type: "line",
        source: "corridors",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": ["get", "color"],
          "line-width": ["case", ["==", ["get", "selected"], true], 5.5, 3],
          "line-opacity": ["case", ["==", ["get", "selected"], true], 0.98, 0.72],
        },
      });

      map.addLayer({
        id: "endpoints-circle",
        type: "circle",
        source: "endpoints",
        paint: {
          "circle-radius": 4.5,
          "circle-color": "#0f172a",
          "circle-stroke-color": ["get", "color"],
          "circle-stroke-width": 2,
        },
      });

      map.addLayer({
        id: "hotspots-circle",
        type: "circle",
        source: "hotspots",
        paint: {
          "circle-radius": [
            "interpolate",
            ["linear"],
            ["get", "frp"],
            1,
            4,
            30,
            8,
            100,
            13,
          ],
          "circle-color": "#fb923c",
          "circle-stroke-color": "#ef4444",
          "circle-stroke-width": 1.5,
          "circle-opacity": 0.82,
        },
      });

      map.on("click", "corridors-line", (e) => {
        const id = e.features?.[0]?.properties?.id;
        if (id) onSelectCorridor(id);
      });

      map.on("mouseenter", "corridors-line", () => {
        map.getCanvas().style.cursor = "pointer";
      });
      map.on("mouseleave", "corridors-line", () => {
        map.getCanvas().style.cursor = "";
      });

      map.on("click", "hotspots-circle", (e) => {
        const f = e.features?.[0];
        if (!f || f.geometry.type !== "Point") return;
        const p = f.properties || {};
        new maplibregl.Popup()
          .setLngLat(f.geometry.coordinates as [number, number])
          .setHTML(
            `<div class="space-y-1">
              <div class="font-semibold text-orange-400">NASA FIRMS VIIRS Hotspot</div>
              <div>FRP: <b>${p.frp} MW</b> · Bright TI4: <b>${p.bright_ti4} K</b></div>
              <div>Confidence: <b>${p.confidence}</b> · Age: <b>${p.age_hours}h</b></div>
            </div>`
          )
          .addTo(map);
      });

      readyRef.current = true;
    });

    mapRef.current = map;
    return () => {
      readyRef.current = false;
      map.remove();
      mapRef.current = null;
    };
  }, [onSelectCorridor]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !readyRef.current) return;

    const corridorFeatures = corridors.map((c) => ({
      type: "Feature" as const,
      properties: {
        id: c.id,
        name: c.name,
        color: RISK_HEX[c.risk_level],
        selected: c.id === selectedId,
      },
      geometry: {
        type: "LineString" as const,
        coordinates: c.coordinates,
      },
    }));

    const endpointFeatures = corridors.flatMap((c) => {
      const start = c.coordinates[0];
      const end = c.coordinates[c.coordinates.length - 1];
      return [start, end].filter(Boolean).map((coord) => ({
        type: "Feature" as const,
        properties: { color: RISK_HEX[c.risk_level] },
        geometry: { type: "Point" as const, coordinates: coord },
      }));
    });

    const hotspotFeatures = hotspots.map((h) => ({
      type: "Feature" as const,
      properties: {
        frp: h.frp,
        bright_ti4: h.bright_ti4,
        confidence: h.confidence,
        age_hours: h.age_hours,
      },
      geometry: {
        type: "Point" as const,
        coordinates: [h.lon, h.lat],
      },
    }));

    (map.getSource("corridors") as maplibregl.GeoJSONSource | undefined)?.setData({
      type: "FeatureCollection",
      features: corridorFeatures,
    });
    (map.getSource("endpoints") as maplibregl.GeoJSONSource | undefined)?.setData({
      type: "FeatureCollection",
      features: endpointFeatures,
    });
    (map.getSource("hotspots") as maplibregl.GeoJSONSource | undefined)?.setData({
      type: "FeatureCollection",
      features: hotspotFeatures,
    });

    const active = corridors.find((c) => c.id === selectedId);
    if (active && active.coordinates.length >= 2) {
      const bounds = new maplibregl.LngLatBounds();
      active.coordinates.forEach((pt) => bounds.extend(pt));
      map.fitBounds(bounds, { padding: 80, duration: 750, maxZoom: 9.0 });
    }
  }, [corridors, hotspots, selectedId]);

  return (
    <div className="relative h-full w-full overflow-hidden rounded-2xl border border-slate-800/80 bg-slate-900">
      <div ref={containerRef} className="h-full w-full" />

      <div className="pointer-events-none absolute bottom-3 left-3 rounded-xl border border-slate-700/70 bg-slate-950/85 px-3 py-2 text-[11px] backdrop-blur-md">
        <div className="mb-1 font-semibold text-slate-300">
          Highway Super-Fog Risk
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {(["LOW", "MODERATE", "HIGH", "CRITICAL"] as RiskLevel[]).map((lvl) => (
            <span key={lvl} className="flex items-center gap-1.5 text-slate-300">
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: RISK_HEX[lvl] }}
              />
              {lvl}
            </span>
          ))}
          <span className="flex items-center gap-1.5 text-orange-300">
            <span className="h-2 w-2 rounded-full border border-red-500 bg-orange-400" />
            FIRMS ({hotspots.length})
          </span>
        </div>
      </div>
    </div>
  );
}
