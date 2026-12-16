import { TZDate } from '@date-fns/tz';
import { getHours, getISODay, getMinutes } from 'date-fns';

export type HoursRow = { weekday: number; opensAtMin: number; closesAtMin: number };

const MINUTES_PER_DAY = 1440;

export function localWeekMinute(at: Date, timezone: string): { weekday: number; minute: number } {
  const local = new TZDate(at.getTime(), timezone);
  return { weekday: getISODay(local), minute: getHours(local) * 60 + getMinutes(local) };
}

function previousWeekday(weekday: number): number {
  return weekday === 1 ? 7 : weekday - 1;
}

function currentInterval(hours: HoursRow[], timezone: string, at: Date): HoursRow | undefined {
  const { weekday, minute } = localWeekMinute(at, timezone);
  const yesterday = previousWeekday(weekday);
  return hours.find(
    (row) =>
      (row.weekday === weekday && row.opensAtMin <= minute && minute < row.closesAtMin) ||
      (row.weekday === yesterday && minute + MINUTES_PER_DAY < row.closesAtMin),
  );
}

export function isOpenAt(hours: HoursRow[], timezone: string, at: Date): boolean {
  return currentInterval(hours, timezone, at) !== undefined;
}

export function closesAtLocal(hours: HoursRow[], timezone: string, at: Date): string | null {
  const interval = currentInterval(hours, timezone, at);
  if (!interval) return null;
  const minuteOfDay = interval.closesAtMin % MINUTES_PER_DAY;
  const hh = String(Math.floor(minuteOfDay / 60)).padStart(2, '0');
  const mm = String(minuteOfDay % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

const MINUTES_PER_WEEK = 7 * MINUTES_PER_DAY;

export function hasOverlappingHours(hours: HoursRow[]): boolean {
  const intervals: [number, number][] = [];
  for (const row of hours) {
    const start = (row.weekday - 1) * MINUTES_PER_DAY + row.opensAtMin;
    const end = (row.weekday - 1) * MINUTES_PER_DAY + row.closesAtMin;
    if (end > MINUTES_PER_WEEK) {
      intervals.push([start, MINUTES_PER_WEEK], [0, end - MINUTES_PER_WEEK]);
    } else {
      intervals.push([start, end]);
    }
  }
  intervals.sort((a, b) => a[0] - b[0]);
  let reachedUntil = 0;
  for (const [start, end] of intervals) {
    if (start < reachedUntil) return true;
    reachedUntil = Math.max(reachedUntil, end);
  }
  return false;
}
