import type { RiskLevel } from "../types";

export const LEVELS: RiskLevel[] = ["LOW", "MODERATE", "HIGH", "CRITICAL"];

export interface Tone {
  label: string;
  /** saturated fill: map lines, plates, bars */
  fill: string;
  /** darker variant that stays legible as text on white */
  ink: string;
  /** readable colour on top of `fill` */
  on: string;
}

export const RISK: Record<RiskLevel, Tone> = {
  LOW: { label: "Safe", fill: "#2E9E83", ink: "#17705B", on: "#FFFFFF" },
  MODERATE: { label: "Caution", fill: "#EFA81E", ink: "#8A5700", on: "#2B1B00" },
  HIGH: { label: "Danger", fill: "#E5572B", ink: "#A63410", on: "#FFFFFF" },
  CRITICAL: { label: "Severe", fill: "#BE1745", ink: "#9B0F36", on: "#FFFFFF" },
};

/** Weights mirror the backend composite score. */
export const FACTOR = {
  inversion: { label: "Trapped cold air", weight: 35, color: "#D08A12" },
  fog: { label: "Fog & wetness", weight: 35, color: "#4F8FBF" },
  smoke: { label: "Nearby fires", weight: 20, color: "#9A5B34" },
  pm25: { label: "Smoke in air", weight: 10, color: "#6B7C8A" },
} as const;

export function levelRank(level: RiskLevel): number {
  return LEVELS.indexOf(level);
}

export function trendOf(prev: RiskLevel, cur: RiskLevel): "up" | "down" | "same" {
  const d = levelRank(cur) - levelRank(prev);
  return d > 0 ? "up" : d < 0 ? "down" : "same";
}

export function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

export function signed(n: number, digits = 1): string {
  const v = Number.isFinite(n) ? n : 0;
  return `${v >= 0 ? "+" : "\u2212"}${Math.abs(v).toFixed(digits).replace(/\.0+$/, "")}`;
}

export function formatVisibility(m: number): string {
  if (!Number.isFinite(m)) return "n/a";
  return m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(1)} km`;
}

export function visibilityClass(m: number): { label: string; color: string } {
  if (m < 50) return { label: "Very dense fog", color: "#E0456F" };
  if (m < 200) return { label: "Dense fog", color: "#F0693F" };
  if (m < 500) return { label: "Moderate fog", color: "#F3B63F" };
  if (m < 1000) return { label: "Shallow fog", color: "#9CC4DE" };
  return { label: "Clear enough", color: "#5CC2A5" };
}

const POINTS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
export function compass(deg: number): string {
  return POINTS[Math.round((((deg % 360) + 360) % 360) / 45) % 8];
}

function parseUtc(iso: string): Date {
  const hasZone = /(Z|[+-]\d{2}:?\d{2})$/.test(iso);
  return new Date(hasZone ? iso : `${iso}Z`);
}

const istFormat = new Intl.DateTimeFormat("en-IN", {
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
  timeZone: "Asia/Kolkata",
});

/** 24h clock time in India Standard Time. */
export function formatIST(iso: string): string {
  const d = parseUtc(iso);
  return Number.isNaN(d.getTime()) ? iso.slice(11, 16) : istFormat.format(d);
}

/** Deterministic pseudo-random so the smoke field doesn't jump on re-render. */
export function seeded(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
