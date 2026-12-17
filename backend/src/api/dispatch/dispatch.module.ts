import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { CourierShiftModule } from '@/api/courier-shift/courier-shift.module.js';
import { DISPATCH_QUEUE, DispatchService } from './dispatch.service.js';
import { DispatchProcessor } from './processors/dispatch.processor.js';

@Module({
  imports: [BullModule.registerQueue({ name: DISPATCH_QUEUE }), CourierShiftModule],
  providers: [DispatchService, DispatchProcessor],
  exports: [DispatchService],
})
export class DispatchModule {}
