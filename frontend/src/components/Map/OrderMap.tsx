'use client';

import { Map as MapIcon, BikeIcon, HomeIcon, StoreIcon } from 'lucide-react';
import { setWorkerUrl } from 'maplibre-gl';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import Map, { Layer, Source } from 'react-map-gl/maplibre';
import type { Feature, LineString } from 'geojson';
import type { Order } from '@/entities/order/order.types';
import { MapMarker } from './MapMarker';
import { useMapStyle } from './useMapStyle';
import 'maplibre-gl/dist/maplibre-gl.css';

setWorkerUrl(new URL('maplibre-gl/dist/maplibre-gl-worker.mjs', import.meta.url).toString());

type OrderMapProps = {
  order: Pick<Order, 'lat' | 'lng' | 'restaurant'>;
  courier?: { lat: number; lng: number } | null;
};

export function OrderMap({ order, courier }: OrderMapProps) {
  const t = useTranslations('order');
  const mapStyle = useMapStyle();
  const [unavailable, setUnavailable] = useState(false);
  const restaurant = [order.restaurant.lng, order.restaurant.lat] as [number, number];
  const customer = [order.lng, order.lat] as [number, number];
  const points: [number, number][] = courier
    ? [restaurant, customer, [courier.lng, courier.lat]]
    : [restaurant, customer];
  const bounds: [[number, number], [number, number]] = [
    [Math.min(...points.map((p) => p[0])), Math.min(...points.map((p) => p[1]))],
    [Math.max(...points.map((p) => p[0])), Math.max(...points.map((p) => p[1]))],
  ];
  const route: Feature<LineString> = {
    type: 'Feature',
    properties: {},
    geometry: {
      type: 'LineString',
      coordinates: [restaurant, customer],
    },
  };

  if (unavailable) {
    return (
      <div className="flex h-64 flex-col items-center justify-center gap-2 rounded-2xl border border-dashed bg-card text-muted-foreground">
        <MapIcon className="size-8" aria-hidden />
        <p>{t('mapUnavailable')}</p>
      </div>
    );
  }

  return (
    <div className="h-64 overflow-hidden rounded-2xl border bg-card">
      <Map
        initialViewState={{
          longitude: order.restaurant.lng,
          latitude: order.restaurant.lat,
          zoom: 12,
        }}
        mapStyle={mapStyle}
        scrollZoom={true}
        dragPan
        doubleClickZoom
        onError={() => setUnavailable(true)}
        onLoad={(event) => {
          event.target.fitBounds(bounds, { padding: 48, maxZoom: 15 });
        }}
      >
        <Source id="order-route" type="geojson" data={route}>
          <Layer
            id="order-route-line"
            type="line"
            paint={{
              'line-color': '#f97316',
              'line-width': 3,
              'line-dasharray': [2, 2],
            }}
          />
        </Source>
        <MapMarker
          lat={order.restaurant.lat}
          lng={order.restaurant.lng}
          label={t('mapRestaurant')}
          icon={StoreIcon}
        />
        <MapMarker
          lat={order.lat}
          lng={order.lng}
          label={t('mapAddress')}
          icon={HomeIcon}
        />
        {courier && (
          <MapMarker lat={courier.lat} lng={courier.lng} label={t('mapCourier')} icon={BikeIcon} />
        )}
      </Map>
    </div>
  );
}
