const INCLUDED_DISTANCE_M = 1000;
const KOPECKS_PER_HRYVNIA = 100;
const ROUTE_FACTOR = 1.3;
const COURIER_SPEED_M_PER_MIN = 25_000 / 60;
const ETA_WINDOW_MIN = 10;

export function deliveryFee(distanceM: number, baseFee: number, perKmFee: number): number {
  const extraKm = Math.max(0, distanceM - INCLUDED_DISTANCE_M) / 1000;
  const raw = baseFee + perKmFee * extraKm;
  return Math.round(raw / KOPECKS_PER_HRYVNIA) * KOPECKS_PER_HRYVNIA;
}

export function travelMinutes(distanceM: number): number {
  return Math.ceil((distanceM * ROUTE_FACTOR) / COURIER_SPEED_M_PER_MIN);
}

export function etaRange(avgPrepMinutes: number, distanceM: number): { min: number; max: number } {
  const min = avgPrepMinutes + travelMinutes(distanceM);
  return { min, max: min + ETA_WINDOW_MIN };
}
