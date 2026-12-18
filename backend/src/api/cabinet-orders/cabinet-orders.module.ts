import { Module } from '@nestjs/common';
import { DispatchModule } from '@/api/dispatch/dispatch.module.js';
import { OrdersModule } from '@/api/orders/orders.module.js';
import { PromoCodesModule } from '@/api/promo-codes/promo-codes.module.js';
import { RealtimeModule } from '@/api/realtime/realtime.module.js';
import { RefundsModule } from '@/api/refunds/refunds.module.js';
import { CabinetOrdersController } from './cabinet-orders.controller.js';
import { CabinetOrdersService } from './cabinet-orders.service.js';

@Module({
  imports: [RealtimeModule, DispatchModule, OrdersModule, RefundsModule, PromoCodesModule],
  controllers: [CabinetOrdersController],
  providers: [CabinetOrdersService],
})
export class CabinetOrdersModule {}
