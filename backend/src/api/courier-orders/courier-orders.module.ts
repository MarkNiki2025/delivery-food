import { Module } from '@nestjs/common';
import { DispatchModule } from '@/api/dispatch/dispatch.module.js';
import { OrdersModule } from '@/api/orders/orders.module.js';
import { CourierOrdersController } from './courier-orders.controller.js';
import { CourierOrdersService } from './courier-orders.service.js';

@Module({
  imports: [OrdersModule, DispatchModule],
  controllers: [CourierOrdersController],
  providers: [CourierOrdersService],
})
export class CourierOrdersModule {}
