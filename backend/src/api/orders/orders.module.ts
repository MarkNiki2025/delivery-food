import { Module } from '@nestjs/common';
import { PromoCodesModule } from '@/api/promo-codes/promo-codes.module.js';
import { OrdersController } from './orders.controller.js';
import { OrdersService } from './orders.service.js';
import { PricingService } from './pricing.service.js';

@Module({
  imports: [PromoCodesModule],
  controllers: [OrdersController],
  providers: [PricingService, OrdersService],
})
export class OrdersModule {}
