const BASE_KOPECKS = 4000;
const PER_KM_KOPECKS = 800;

export function courierEarning(distanceM: number): number {
  const kopecks = BASE_KOPECKS + (PER_KM_KOPECKS * distanceM) / 1000;
  return Math.round(kopecks / 100) * 100;
}
