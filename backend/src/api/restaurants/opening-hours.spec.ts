import { closesAtLocal, hasOverlappingHours, isOpenAt, localWeekMinute } from './opening-hours.js';

const daily = (opensAtMin: number, closesAtMin: number) =>
  [1, 2, 3, 4, 5, 6, 7].map((weekday) => ({ weekday, opensAtMin, closesAtMin }));

describe('localWeekMinute', () => {
  it('converts an instant to ISO weekday and minute in the restaurant timezone', () => {
    expect(localWeekMinute(new Date('2026-12-15T10:00:00Z'), 'Europe/Kyiv')).toEqual({ weekday: 2, minute: 720 });
  });

  it('moves to the next day when local midnight has passed', () => {
    expect(localWeekMinute(new Date('2026-12-14T23:30:00Z'), 'Europe/Kyiv')).toEqual({ weekday: 2, minute: 90 });
  });
});

describe('isOpenAt', () => {
  it('is open inside regular hours in Kyiv', () => {
    expect(isOpenAt(daily(600, 1320), 'Europe/Kyiv', new Date('2026-12-15T10:00:00Z'))).toBe(true);
  });

  it('is open right at opening minute and closed right at closing minute', () => {
    expect(isOpenAt(daily(600, 1320), 'Europe/Kyiv', new Date('2026-12-15T08:00:00Z'))).toBe(true);
    expect(isOpenAt(daily(600, 1320), 'Europe/Kyiv', new Date('2026-12-15T20:00:00Z'))).toBe(false);
  });

  it('stays open after midnight using the previous day row', () => {
    const mondayOnly = [{ weekday: 1, opensAtMin: 660, closesAtMin: 1560 }];
    expect(isOpenAt(mondayOnly, 'Europe/Kyiv', new Date('2026-12-14T23:30:00Z'))).toBe(true);
    expect(isOpenAt(mondayOnly, 'Europe/Kyiv', new Date('2026-12-15T00:30:00Z'))).toBe(false);
  });

  it('carries a Sunday night row into Monday morning', () => {
    const sundayOnly = [{ weekday: 7, opensAtMin: 1200, closesAtMin: 1560 }];
    expect(isOpenAt(sundayOnly, 'Europe/Kyiv', new Date('2026-12-13T23:00:00Z'))).toBe(true);
  });

  it('is closed on a day without rows', () => {
    const mondayOnly = [{ weekday: 1, opensAtMin: 600, closesAtMin: 1320 }];
    expect(isOpenAt(mondayOnly, 'Europe/Kyiv', new Date('2026-12-15T10:00:00Z'))).toBe(false);
  });

  it('gives different answers for the same instant in different timezones', () => {
    const at = new Date('2026-12-15T20:30:00Z');
    expect(isOpenAt(daily(600, 1320), 'Europe/Kyiv', at)).toBe(false);
    expect(isOpenAt(daily(600, 1320), 'Europe/Warsaw', at)).toBe(true);
  });

  it('handles the DST switch day', () => {
    expect(isOpenAt(daily(600, 1320), 'Europe/Kyiv', new Date('2026-03-29T07:30:00Z'))).toBe(true);
  });
});

describe('closesAtLocal', () => {
  it('reports closing time of the current interval', () => {
    expect(closesAtLocal(daily(660, 1560), 'Europe/Kyiv', new Date('2026-12-15T10:00:00Z'))).toBe('02:00');
    expect(closesAtLocal(daily(600, 1320), 'Europe/Kyiv', new Date('2026-12-15T10:00:00Z'))).toBe('22:00');
  });

  it('reports closing time when open from the previous day', () => {
    const mondayOnly = [{ weekday: 1, opensAtMin: 660, closesAtMin: 1560 }];
    expect(closesAtLocal(mondayOnly, 'Europe/Kyiv', new Date('2026-12-14T23:30:00Z'))).toBe('02:00');
  });

  it('returns null when closed', () => {
    expect(closesAtLocal(daily(600, 1320), 'Europe/Kyiv', new Date('2026-12-15T21:00:00Z'))).toBeNull();
  });
});

describe('hasOverlappingHours', () => {
  it('accepts a regular week and two separate intervals in one day', () => {
    expect(hasOverlappingHours(daily(600, 1320))).toBe(false);
    expect(
      hasOverlappingHours([
        { weekday: 1, opensAtMin: 480, closesAtMin: 720 },
        { weekday: 1, opensAtMin: 720, closesAtMin: 1320 },
      ]),
    ).toBe(false);
  });

  it('rejects intervals that overlap within one day', () => {
    expect(
      hasOverlappingHours([
        { weekday: 3, opensAtMin: 600, closesAtMin: 900 },
        { weekday: 3, opensAtMin: 840, closesAtMin: 1200 },
      ]),
    ).toBe(true);
  });

  it('rejects an after-midnight interval that runs into the next day', () => {
    expect(
      hasOverlappingHours([
        { weekday: 1, opensAtMin: 660, closesAtMin: 1560 },
        { weekday: 2, opensAtMin: 60, closesAtMin: 600 },
      ]),
    ).toBe(true);
  });

  it('rejects a Sunday night interval that runs into Monday morning', () => {
    expect(
      hasOverlappingHours([
        { weekday: 7, opensAtMin: 1200, closesAtMin: 1560 },
        { weekday: 1, opensAtMin: 0, closesAtMin: 60 },
      ]),
    ).toBe(true);
  });

  it('allows an after-midnight interval followed by a later opening', () => {
    expect(hasOverlappingHours(daily(660, 1560))).toBe(false);
  });
});
