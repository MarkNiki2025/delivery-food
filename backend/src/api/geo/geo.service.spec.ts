import { AppException } from '@/common/errors/app.exception.js';
import { GeoService, type GeoCache } from './geo.service.js';

const KHRESHCHATYK_22 = {
  type: 'FeatureCollection',
  features: [
    {
      geometry: { type: 'Point', coordinates: [30.5230925, 50.4498465] },
      properties: { street: 'вулиця Хрещатик', housenumber: '22', city: 'Київ' },
    },
    {
      geometry: { type: 'Point', coordinates: [30.5232882, 50.4498972] },
      properties: { name: 'Ощадбанк', street: 'вулиця Хрещатик', housenumber: '22', city: 'Київ' },
    },
    {
      geometry: { type: 'Point', coordinates: [30.52, 50.45] },
      properties: { name: 'Київ', city: 'Київ' },
    },
  ],
};

function memoryCache(): GeoCache & { store: Map<string, string> } {
  const store = new Map<string, string>();
  return {
    store,
    get: async (key) => store.get(key) ?? null,
    set: async (key, value) => {
      store.set(key, value);
    },
  };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}

describe('GeoService', () => {
  let cache: ReturnType<typeof memoryCache>;
  let fetchMock: ReturnType<typeof vi.fn<typeof fetch>>;
  let geo: GeoService;

  beforeEach(() => {
    cache = memoryCache();
    fetchMock = vi.fn<typeof fetch>();
    geo = new GeoService(cache, 'https://photon.test', fetchMock);
  });

  it('turns Photon GeoJSON into labels with lat before lng', async () => {
    fetchMock.mockResolvedValue(jsonResponse(KHRESHCHATYK_22));
    expect(await geo.search({ q: 'Хрещатик 22' })).toEqual({
      items: [
        { label: 'вулиця Хрещатик 22, Київ', lat: 50.4498465, lng: 30.5230925 },
        { label: 'Ощадбанк, вулиця Хрещатик 22, Київ', lat: 50.4498972, lng: 30.5232882 },
        { label: 'Київ', lat: 50.45, lng: 30.52 },
      ],
    });
  });

  it('drops results that repeat the same label and point', async () => {
    const park = {
      geometry: { type: 'Point', coordinates: [30.5470072, 50.4471519] },
      properties: { name: 'Хрещатий парк', city: 'Київ' },
    };
    fetchMock.mockResolvedValue(jsonResponse({ features: [park, park, KHRESHCHATYK_22.features[0]] }));
    expect(await geo.search({ q: 'Хрещатий парк' })).toEqual({
      items: [
        { label: 'Хрещатий парк, Київ', lat: 50.4471519, lng: 30.5470072 },
        { label: 'вулиця Хрещатик 22, Київ', lat: 50.4498465, lng: 30.5230925 },
      ],
    });
  });

  it('asks Photon for five results inside Ukraine near the given point', async () => {
    fetchMock.mockResolvedValue(jsonResponse(KHRESHCHATYK_22));
    await geo.search({ q: 'Хрещатик 22', lat: 50.45, lng: 30.52 });
    const url = new URL(fetchMock.mock.calls[0][0] as string);
    expect(url.origin + url.pathname).toBe('https://photon.test/api');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      q: 'Хрещатик 22',
      limit: '5',
      bbox: '22.1,44.3,40.3,52.4',
      lat: '50.45',
      lon: '30.52',
    });
  });

  it('serves a repeated search from the cache, ignoring case and spaces', async () => {
    fetchMock.mockResolvedValue(jsonResponse(KHRESHCHATYK_22));
    const first = await geo.search({ q: 'Хрещатик 22' });
    const second = await geo.search({ q: '  ХРЕЩАТИК   22 ' });
    expect(second).toEqual(first);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('reverse geocodes a point and caches it', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ features: [KHRESHCHATYK_22.features[0]] }));
    const result = await geo.reverse({ lat: 50.4474, lng: 30.5223 });
    await geo.reverse({ lat: 50.447400001, lng: 30.522300001 });
    expect(result.items[0].label).toBe('вулиця Хрещатик 22, Київ');
    const url = new URL(fetchMock.mock.calls[0][0] as string);
    expect(url.pathname).toBe('/reverse');
    expect(url.searchParams.get('lat')).toBe('50.4474');
    expect(url.searchParams.get('lon')).toBe('30.5223');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['a server error', () => Promise.resolve(jsonResponse({}, 500))],
    ['a timeout', () => Promise.reject(new DOMException('timed out', 'TimeoutError'))],
    ['a network failure', () => Promise.reject(new TypeError('fetch failed'))],
  ])('reports %s as GEOCODER_UNAVAILABLE and caches nothing', async (_label, failure) => {
    fetchMock.mockImplementation(failure);
    const error = await geo.search({ q: 'Хрещатик 22' }).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(AppException);
    expect((error as AppException).code).toBe('GEOCODER_UNAVAILABLE');
    expect((error as AppException).getStatus()).toBe(503);
    expect(cache.store.size).toBe(0);
  });
});
