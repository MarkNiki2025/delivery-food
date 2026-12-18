import { Injectable, Logger } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import { PrismaService } from '@/infra/prisma/prisma.service.js';
import { RealtimeGateway } from './realtime.gateway.js';
import { type CourierLocationEvent, ORDER_VIEWS, type OrderViews } from './realtime.types.js';

const SYSTEM_VIEWER = { id: 'system', role: 'ADMIN' } as const;

@Injectable()
export class RealtimeService {
  private readonly logger = new Logger(RealtimeService.name);

  constructor(
    private readonly gateway: RealtimeGateway,
    private readonly prisma: PrismaService,
    private readonly moduleRef: ModuleRef,
  ) {}

  async orderChanged(orderId: string): Promise<void> {
    try {
      const orders = this.moduleRef.get<OrderViews>(ORDER_VIEWS, { strict: false });
      const view = await orders.findVisible(SYSTEM_VIEWER, orderId);
      const { courierId } = await this.prisma.order.findUniqueOrThrow({
        where: { id: orderId },
        select: { courierId: true },
      });
      const rooms = [`order:${orderId}`, `restaurant:${view.restaurantId}`, 'admin'];
      if (courierId) rooms.push(`courier:${courierId}`);
      const order = { ...view, courierEarning: null };
      this.gateway.server.to(rooms).emit('order:updated', { historyId: view.historyId, order });
    } catch (error) {
      this.logger.warn(`order:updated for ${orderId} was not sent: ${String(error)}`);
    }
  }

  courierChanged(courierId: string): void {
    try {
      this.gateway.server.to(`courier:${courierId}`).emit('courier:changed');
    } catch (error) {
      this.logger.warn(`courier:changed for ${courierId} was not sent: ${String(error)}`);
    }
  }

  courierLocation(event: CourierLocationEvent): void {
    try {
      this.gateway.server.to(`order:${event.orderId}`).emit('order:courier-location', event);
    } catch (error) {
      this.logger.warn(`order:courier-location for ${event.orderId} was not sent: ${String(error)}`);
    }
  }
}
