import { Module } from '@nestjs/common';
import { OrdersModule } from '@/api/orders/orders.module.js';
import { PromoCodesModule } from '@/api/promo-codes/promo-codes.module.js';
import { RefundsModule } from '@/api/refunds/refunds.module.js';
import { CabinetOrdersController } from './cabinet-orders.controller.js';
import { CabinetOrdersService } from './cabinet-orders.service.js';

@Module({
  imports: [OrdersModule, RefundsModule, PromoCodesModule],
  controllers: [CabinetOrdersController],
  providers: [CabinetOrdersService],
})
export class CabinetOrdersModule {}
