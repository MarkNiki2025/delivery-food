import { Module } from '@nestjs/common';
import { OrdersModule } from '@/api/orders/orders.module.js';
import { PromoCodesModule } from '@/api/promo-codes/promo-codes.module.js';
import { RealtimeModule } from '@/api/realtime/realtime.module.js';
import { RefundsModule } from '@/api/refunds/refunds.module.js';
import { AdminOrdersController } from './admin-orders.controller.js';
import { AdminOrdersService } from './admin-orders.service.js';

@Module({
  imports: [OrdersModule, PromoCodesModule, RealtimeModule, RefundsModule],
  controllers: [AdminOrdersController],
  providers: [AdminOrdersService],
})
export class AdminOrdersModule {}
