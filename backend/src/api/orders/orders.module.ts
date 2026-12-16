import { Module } from '@nestjs/common';
import { OrdersController } from './orders.controller.js';
import { PricingService } from './pricing.service.js';

@Module({
  controllers: [OrdersController],
  providers: [PricingService],
})
export class OrdersModule {}
