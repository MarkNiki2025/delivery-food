import { queryOptions } from '@tanstack/react-query';
import type { OrderStatus } from '@/entities/order/order.types';
import { listCabinetOrders } from './cabinet-order.api';

export const BOARD_STATUSES = ['PAID', 'PREPARING', 'READY'] as const satisfies readonly OrderStatus[];

export type BoardStatus = (typeof BOARD_STATUSES)[number];

export function isOnBoard(status: OrderStatus): status is BoardStatus {
  return BOARD_STATUSES.some((item) => item === status);
}

const BOARD_LIMIT = 100;
const POLL_MS = 5000;

export const cabinetOrderKeys = {
  all: ['cabinet-orders'] as const,
  board: () => [...cabinetOrderKeys.all, 'board'] as const,
};

export function activeCabinetOrdersQuery() {
  return queryOptions({
    queryKey: cabinetOrderKeys.board(),
    queryFn: () => listCabinetOrders([...BOARD_STATUSES], BOARD_LIMIT),
    refetchInterval: POLL_MS,
    staleTime: 0,
  });
}
