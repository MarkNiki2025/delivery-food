import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { PromoCodesModule } from '@/api/promo-codes/promo-codes.module.js';
import { RealtimeModule } from '@/api/realtime/realtime.module.js';
import { RefundsModule } from '@/api/refunds/refunds.module.js';
import { PaymentsController } from './payments.controller.js';
import { PaymentsService } from './payments.service.js';
import { PAYMENTS_QUEUE, PaymentsProcessor } from './processors/payments.processor.js';

@Module({
  imports: [RealtimeModule, BullModule.registerQueue({ name: PAYMENTS_QUEUE }), PromoCodesModule, RefundsModule],
  controllers: [PaymentsController],
  providers: [PaymentsService, PaymentsProcessor],
  exports: [PaymentsService],
})
export class PaymentsModule {}
