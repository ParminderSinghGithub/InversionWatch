import type { AdvisoryResponse, CorridorsSnapshot, LocationCheckResponse } from "./types";

const API_BASE = (
  import.meta.env.VITE_API_URL ||
  "https://rgqip70ds6.execute-api.ap-southeast-2.amazonaws.com"
).replace(/\/$/, "");

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { "Content-Type": "application/json" },
    ...init,
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export function fetchCorridors(): Promise<CorridorsSnapshot> {
  return requestJson<CorridorsSnapshot>("/corridors");
}

export function refreshCorridors(): Promise<CorridorsSnapshot> {
  return requestJson<CorridorsSnapshot>("/refresh", { method: "POST" });
}

export function fetchAdvisory(corridorId: string): Promise<AdvisoryResponse> {
  return requestJson<AdvisoryResponse>("/advisory", {
    method: "POST",
    body: JSON.stringify({ corridor_id: corridorId }),
  });
}

export function subscribeAlerts(
  email: string
): Promise<{ subscribed: boolean; email: string; message: string }> {
  return requestJson("/subscribe", {
    method: "POST",
    body: JSON.stringify({ email }),
  });
}

export function checkLocation(lat: number, lon: number): Promise<LocationCheckResponse> {
  return requestJson<LocationCheckResponse>("/check-location", {
    method: "POST",
    body: JSON.stringify({ lat, lon }),
  });
}
