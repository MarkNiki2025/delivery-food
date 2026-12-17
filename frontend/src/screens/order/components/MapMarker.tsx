'use client';

import type { LucideIcon } from 'lucide-react';
import { Marker } from 'react-map-gl/maplibre';

type MapMarkerProps = {
  lat: number;
  lng: number;
  label: string;
  icon: LucideIcon;
};

export function MapMarker({ lat, lng, label, icon: Icon }: MapMarkerProps) {
  return (
    <Marker longitude={lng} latitude={lat} anchor="center">
      <div
        aria-label={label}
        title={label}
        className="group relative flex size-9 items-center justify-center rounded-full border-2 border-white bg-primary text-primary-foreground shadow-lg"
      >
        <Icon className="size-4" aria-hidden />
        <span className="pointer-events-none absolute top-full mt-1 whitespace-nowrap rounded-md bg-card px-2 py-1 text-xs font-medium text-card-foreground opacity-0 shadow-sm transition-opacity group-hover:opacity-100 group-focus:opacity-100">
          {label}
        </span>
      </div>
    </Marker>
  );
}
