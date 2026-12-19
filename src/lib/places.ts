import type { Destination } from '../cities';

const cache = new Map<string, Destination[]>();
let lastRequest = 0;

/** Coordinates are entered latitude first, like common map share links. */
export function coordinateDestination(query: string): Destination | null {
  const match = query.trim().match(/^(-?\d+(?:\.\d+)?)\s*[,;]\s*(-?\d+(?:\.\d+)?)$/);
  if (!match) return null;
  const lat = Number(match[1]), lng = Number(match[2]);
  if (Math.abs(lat) > 85.051129 || Math.abs(lng) > 180) throw new Error('Enlem −85.05…85.05, boylam −180…180 arasında olmalı.');
  return { center: [lng, lat], name: `${lat.toFixed(5)}, ${lng.toFixed(5)}` };
}

export async function searchPlaces(query: string, signal: AbortSignal): Promise<Destination[]> {
  const coordinates = coordinateDestination(query);
  if (coordinates) return [coordinates];
  const key = query.trim().toLocaleLowerCase('tr');
  if (cache.has(key)) return cache.get(key)!;
  if (Date.now() - lastRequest < 1100) throw new Error('Yeni arama için bir saniye bekle.');
  lastRequest = Date.now();
  const url = new URL(import.meta.env.VITE_GEOCODER_URL || 'https://photon.komoot.io/api/');
  url.searchParams.set('q', query.trim());
  url.searchParams.set('limit', '5');
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error('Konum araması şu an kullanılamıyor. Koordinat girebilir veya haritadan seçebilirsin.');
  const data = await response.json();
  const seen = new Set<string>();
  const results: Destination[] = (data.features ?? []).flatMap((feature: {
    geometry?: { coordinates?: number[] };
    properties?: Record<string, string>;
  }) => {
    const c = feature.geometry?.coordinates;
    const p = feature.properties ?? {};
    if (!c || !Number.isFinite(c[0]) || !Number.isFinite(c[1]) || Math.abs(c[0]) > 180 || Math.abs(c[1]) > 85.051129) return [];
    const street = [p.street, p.housenumber].filter(Boolean).join(' ');
    const name = [...new Set([p.name, street, p.district, p.city, p.state, p.country].filter(Boolean))].join(', ');
    const identity = `${name}:${c[0].toFixed(3)},${c[1].toFixed(3)}`;
    if (seen.has(identity)) return [];
    seen.add(identity);
    return [{ center: [c[0], c[1]] as [number, number], name: name || query.trim() }];
  });
  cache.set(key, results);
  return results;
}
