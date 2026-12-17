import { Module } from '@nestjs/common';
import { CourierShiftController } from './courier-shift.controller.js';
import { CourierShiftService } from './courier-shift.service.js';

@Module({
  controllers: [CourierShiftController],
  providers: [CourierShiftService],
  exports: [CourierShiftService],
})
export class CourierShiftModule {}
