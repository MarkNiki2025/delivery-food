'use client';

import { useTheme } from 'next-themes';

export function useMapStyle() {
  const { resolvedTheme } = useTheme();
  return resolvedTheme === 'dark'
    ? 'https://tiles.openfreemap.org/styles/dark'
    : 'https://tiles.openfreemap.org/styles/liberty';
}
