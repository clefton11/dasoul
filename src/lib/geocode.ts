"use client";

export interface GeocodeResult {
  latitude: number;
  longitude: number;
  displayName: string;
}

/**
 * Look up a location string via OpenStreetMap Nominatim.
 * Free, no API key needed. Rate limited to ~1 req/sec — fine for uploads.
 * Returns null if nothing is found or the request fails.
 */
export async function geocode(
  query: string,
  signal?: AbortSignal
): Promise<GeocodeResult | null> {
  const q = query.trim();
  if (!q) return null;
  try {
    const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(q)}`;
    const res = await fetch(url, {
      signal,
      headers: {
        // Nominatim politely asks for a real identifier
        Accept: "application/json"
      }
    });
    if (!res.ok) return null;
    const data: Array<{ lat: string; lon: string; display_name: string }> =
      await res.json();
    if (!data.length) return null;
    const first = data[0];
    return {
      latitude: parseFloat(first.lat),
      longitude: parseFloat(first.lon),
      displayName: first.display_name
    };
  } catch {
    return null;
  }
}
