'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

const ACTIVATION_OFFSET_PX = 120;
const BOTTOM_TOLERANCE_PX = 2;

export function sectionId(categoryId: string) {
  return `category-${categoryId}`;
}

function findActive(ids: string[]): string | null {
  const atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - BOTTOM_TOLERANCE_PX;
  if (atBottom) return ids.at(-1) ?? null;
  let active = ids[0] ?? null;
  for (const id of ids) {
    const top = document.getElementById(sectionId(id))?.getBoundingClientRect().top;
    if (top !== undefined && top <= ACTIVATION_OFFSET_PX) active = id;
  }
  return active;
}

export function useActiveCategory(categoryIds: string[]) {
  const [activeId, setActiveId] = useState<string | null>(null);
  const scrollingToSelected = useRef(false);
  const key = categoryIds.join(',');

  useEffect(() => {
    const ids = key ? key.split(',') : [];
    let frame = 0;
    const update = () => {
      if (scrollingToSelected.current) return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setActiveId(findActive(ids)));
    };
    const release = () => {
      scrollingToSelected.current = false;
    };
    update();
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    const releaseEvents = ['scrollend', 'wheel', 'touchstart', 'keydown'] as const;
    for (const event of releaseEvents) window.addEventListener(event, release, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
      for (const event of releaseEvents) window.removeEventListener(event, release);
    };
  }, [key]);

  const select = useCallback((id: string) => {
    scrollingToSelected.current = true;
    setActiveId(id);
    document.getElementById(sectionId(id))?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, []);

  return [activeId ?? categoryIds[0] ?? null, select] as const;
}
