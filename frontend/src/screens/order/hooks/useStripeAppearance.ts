'use client';

import type { Appearance } from '@stripe/stripe-js';
import { useTheme } from 'next-themes';
import { useEffect, useState } from 'react';

const GEIST_CSS = 'https://fonts.googleapis.com/css2?family=Geist:wght@400;500&display=swap';

function cssVarToRgb(name: string): string {
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const canvas = document.createElement('canvas');
  canvas.width = 1;
  canvas.height = 1;
  const context = canvas.getContext('2d');
  if (!context) return value;
  context.fillStyle = value;
  context.fillRect(0, 0, 1, 1);
  const [r, g, b] = context.getImageData(0, 0, 1, 1).data;
  return `rgb(${r}, ${g}, ${b})`;
}

function buildAppearance(dark: boolean): Appearance {
  const primary = cssVarToRgb('--primary');
  const input = cssVarToRgb('--input');
  return {
    theme: dark ? 'night' : 'stripe',
    variables: {
      colorPrimary: primary,
      colorBackground: cssVarToRgb('--card'),
      colorText: cssVarToRgb('--foreground'),
      colorTextSecondary: cssVarToRgb('--muted-foreground'),
      colorDanger: cssVarToRgb('--destructive'),
      fontFamily: 'Geist, system-ui, sans-serif',
      borderRadius: '12px',
    },
    rules: {
      '.Input': { borderColor: input, boxShadow: 'none' },
      '.Input:focus': { borderColor: primary, boxShadow: `0 0 0 3px ${primary.replace('rgb', 'rgba').replace(')', ', 0.25)')}` },
      '.Label': { fontWeight: '500' },
    },
  };
}

export const STRIPE_FONTS = [{ cssSrc: GEIST_CSS }];

export function useStripeAppearance(): Appearance | null {
  const { resolvedTheme } = useTheme();
  const [appearance, setAppearance] = useState<Appearance | null>(null);

  useEffect(() => {
    if (!resolvedTheme) return;
    const frame = requestAnimationFrame(() => setAppearance(buildAppearance(resolvedTheme === 'dark')));
    return () => cancelAnimationFrame(frame);
  }, [resolvedTheme]);

  return appearance;
}
