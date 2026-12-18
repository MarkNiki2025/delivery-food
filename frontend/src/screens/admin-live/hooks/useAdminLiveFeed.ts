'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { adminOrderKeys } from '@/entities/admin-order/admin-order.queries';
import { connectSocket } from '@/shared/socket/socket';

export function useAdminLiveFeed() {
  const queryClient = useQueryClient();

  useEffect(() => {
    const socket = connectSocket();

    const onUpdated = () => {
      queryClient.invalidateQueries({ queryKey: adminOrderKeys.live });
    };

    socket.on('order:updated', onUpdated);

    return () => {
      socket.off('order:updated', onUpdated);
    };
  }, [queryClient]);
}
