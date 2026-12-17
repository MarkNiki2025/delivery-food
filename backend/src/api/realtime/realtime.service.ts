import { Injectable } from '@nestjs/common';
import type { OrderView } from '@/api/orders/orders.types.js';
import { RealtimeGateway } from './realtime.gateway.js';

@Injectable()
export class RealtimeService {
  constructor(private readonly gateway: RealtimeGateway) {}

  orderUpdated(order: OrderView): void {
    this.gateway.server
      .to([`order:${order.id}`, `restaurant:${order.restaurantId}`])
      .emit('order:updated', { historyId: order.historyId, order });
  }
}
