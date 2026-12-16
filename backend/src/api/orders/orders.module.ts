import { Module } from '@nestjs/common';
import { PricingModule } from '@/api/pricing/pricing.module.js';
import { PromoCodesModule } from '@/api/promo-codes/promo-codes.module.js';
import { OrdersController } from './orders.controller.js';
import { OrdersService } from './orders.service.js';

@Module({
  imports: [PricingModule, PromoCodesModule],
  controllers: [OrdersController],
  providers: [OrdersService],
})
export class OrdersModule {}
