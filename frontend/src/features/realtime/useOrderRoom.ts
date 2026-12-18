'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { orderKeys } from '@/entities/order/order.queries';
import type { Order } from '@/entities/order/order.types';
import { connectSocket, getSocket } from '@/shared/socket/socket';

type JoinAck = { ok: true; historyId: string; order: Order } | { ok: false; code: 'NOT_FOUND' };
type OrderUpdatedPayload = { historyId: string; order: Order };
type CourierLocationPayload = { orderId: string; lat: number; lng: number; etaMinutes: number | null; at: string };

export function useOrderRoom(orderId: string | undefined) {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!orderId) return;
    const socket = connectSocket();

    const applyOrder = (historyId: string, order: Order) => {
      queryClient.setQueryData<Order>(orderKeys.detail(orderId), (current) => {
        if (current && BigInt(current.historyId) >= BigInt(historyId)) return current;
        return order;
      });
    };

    const onConnect = () => {
      socket.emit('order:join', { orderId }, (ack: JoinAck) => {
        if (ack.ok) applyOrder(ack.historyId, ack.order);
      });
    };

    const onUpdated = (payload: OrderUpdatedPayload) => {
      applyOrder(payload.historyId, payload.order);
    };

    const onCourierLocation = (payload: CourierLocationPayload) => {
      queryClient.setQueryData<Order>(orderKeys.detail(orderId), (current) => {
        if (!current || !current.courier) return current;
        return { ...current, courier: { ...current.courier, lat: payload.lat, lng: payload.lng, etaMinutes: payload.etaMinutes } };
      });
    };

    socket.on('connect', onConnect);
    socket.on('order:updated', onUpdated);
    socket.on('order:courier-location', onCourierLocation);
    if (socket.connected) onConnect();

    return () => {
      socket.emit('order:leave', { orderId });
      socket.off('connect', onConnect);
      socket.off('order:updated', onUpdated);
      socket.off('order:courier-location', onCourierLocation);
    };
  }, [orderId, queryClient]);
}

export { getSocket };
