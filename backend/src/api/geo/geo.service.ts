import { HttpStatus } from '@nestjs/common';
import { AppException } from '@/common/errors/app.exception.js';

export type GeoCache = {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
};

export type GeoItem = { label: string; lat: number; lng: number };

export type GeoResult = { items: GeoItem[] };

type PhotonFeature = {
  geometry: { coordinates: [number, number] };
  properties: { name?: string; street?: string; housenumber?: string; city?: string };
};

const UKRAINE_BBOX = '22.1,44.3,40.3,52.4';
const SEARCH_LIMIT = '5';
const TIMEOUT_MS = 3000;

export class GeoService {
  constructor(
    private readonly cache: GeoCache,
    private readonly photonUrl: string,
    private readonly fetcher: typeof fetch = fetch,
  ) {}

  search(query: { q: string; lat?: number; lng?: number }): Promise<GeoResult> {
    const q = query.q.trim().replace(/\s+/g, ' ');
    const near = query.lat === undefined || query.lng === undefined ? null : { lat: query.lat, lng: query.lng };
    const params = new URLSearchParams({ q, limit: SEARCH_LIMIT, bbox: UKRAINE_BBOX });
    if (near) {
      params.set('lat', String(near.lat));
      params.set('lon', String(near.lng));
    }
    const nearKey = near ? `${near.lat.toFixed(2)},${near.lng.toFixed(2)}` : '-';
    return this.cached(`geo:search:${q.toLowerCase()}:${nearKey}`, `/api?${params}`);
  }

  reverse(point: { lat: number; lng: number }): Promise<GeoResult> {
    const lat = point.lat.toFixed(5);
    const lng = point.lng.toFixed(5);
    const params = new URLSearchParams({ lat: String(Number(lat)), lon: String(Number(lng)), limit: '1' });
    return this.cached(`geo:reverse:${lat},${lng}`, `/reverse?${params}`);
  }

  private async cached(key: string, path: string): Promise<GeoResult> {
    const hit = await this.cache.get(key);
    if (hit) return JSON.parse(hit) as GeoResult;
    const result = { items: unique((await this.photon(path)).map(toItem)) };
    await this.cache.set(key, JSON.stringify(result));
    return result;
  }

  private async photon(path: string): Promise<PhotonFeature[]> {
    try {
      const res = await this.fetcher(`${this.photonUrl}${path}`, { signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (!res.ok) throw new Error(`Photon answered ${res.status}`);
      const body = (await res.json()) as { features?: PhotonFeature[] };
      return body.features ?? [];
    } catch {
      throw new AppException('GEOCODER_UNAVAILABLE', HttpStatus.SERVICE_UNAVAILABLE);
    }
  }
}

function toItem({ geometry, properties }: PhotonFeature): GeoItem {
  const street = [properties.street, properties.housenumber].filter(Boolean).join(' ');
  const parts = [properties.name, street, properties.city].filter((part): part is string => Boolean(part));
  const [lng, lat] = geometry.coordinates;
  return { label: [...new Set(parts)].join(', '), lat, lng };
}

function unique(items: GeoItem[]): GeoItem[] {
  const seen = new Set<string>();
  return items.filter((item) => {
    const key = `${item.label}|${item.lat}|${item.lng}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
