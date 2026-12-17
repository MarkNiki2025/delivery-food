'use client';

import { useEffect, useState } from 'react';

const TICK_MS = 1000;

export function useSecondsLeft(deadline: string | null | undefined) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!deadline) return;
    const timer = window.setInterval(() => setNow(Date.now()), TICK_MS);
    return () => window.clearInterval(timer);
  }, [deadline]);

  return deadline ? Math.max(0, Math.ceil((new Date(deadline).getTime() - now) / TICK_MS)) : 0;
}
