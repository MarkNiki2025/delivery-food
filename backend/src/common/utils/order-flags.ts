import { etaRange } from './delivery.js';

const NO_COURIER_AFTER_MS = 5 * 60_000;

export function isNoCourier(order: { courierId: string | null; dispatchStartedAt: Date | null }, now: Date): boolean {
  if (order.courierId || !order.dispatchStartedAt) return false;
  return now.getTime() - order.dispatchStartedAt.getTime() > NO_COURIER_AFTER_MS;
}

export function isDelayed(
  order: { paidAt: Date | null; avgPrepMinutes: number; distanceM: number },
  now: Date,
): boolean {
  if (!order.paidAt) return false;
  const latestMinutes = etaRange(order.avgPrepMinutes, order.distanceM).max;
  return now.getTime() > order.paidAt.getTime() + latestMinutes * 60_000;
}
