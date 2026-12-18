import { Module } from '@nestjs/common';
import { RealtimeModule } from '@/api/realtime/realtime.module.js';
import { COURIER_LOCATIONS } from '@/api/realtime/realtime.types.js';
import { CourierShiftController } from './courier-shift.controller.js';
import { CourierShiftService } from './courier-shift.service.js';

@Module({
  imports: [RealtimeModule],
  controllers: [CourierShiftController],
  providers: [CourierShiftService, { provide: COURIER_LOCATIONS, useExisting: CourierShiftService }],
  exports: [CourierShiftService, COURIER_LOCATIONS],
})
export class CourierShiftModule {}
