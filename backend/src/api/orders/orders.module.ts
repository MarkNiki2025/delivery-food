import { Module } from '@nestjs/common';
import { CourierShiftModule } from '@/api/courier-shift/courier-shift.module.js';
import { FxModule } from '@/api/fx/fx.module.js';
import { PaymentsModule } from '@/api/payments/payments.module.js';
import { PricingModule } from '@/api/pricing/pricing.module.js';
import { PromoCodesModule } from '@/api/promo-codes/promo-codes.module.js';
import { RefundsModule } from '@/api/refunds/refunds.module.js';
import { OrdersController } from './orders.controller.js';
import { OrdersService } from './orders.service.js';

@Module({
  imports: [CourierShiftModule, FxModule, PricingModule, PromoCodesModule, PaymentsModule, RefundsModule],
  controllers: [OrdersController],
  exports: [OrdersService],
  providers: [OrdersService],
})
export class OrdersModule {}
