import { Module } from '@nestjs/common';
import { CourierShiftModule } from '@/api/courier-shift/courier-shift.module.js';
import { DispatchModule } from '@/api/dispatch/dispatch.module.js';
import { OrdersModule } from '@/api/orders/orders.module.js';
import { RealtimeModule } from '@/api/realtime/realtime.module.js';
import { CourierOrdersController } from './courier-orders.controller.js';
import { CourierOrdersService } from './courier-orders.service.js';

@Module({
  imports: [RealtimeModule, OrdersModule, DispatchModule, CourierShiftModule],
  controllers: [CourierOrdersController],
  providers: [CourierOrdersService],
})
export class CourierOrdersModule {}
