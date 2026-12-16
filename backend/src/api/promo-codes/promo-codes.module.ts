import { Module } from '@nestjs/common';
import { PromoCodesService } from './promo-codes.service.js';

@Module({
  providers: [PromoCodesService],
  exports: [PromoCodesService],
})
export class PromoCodesModule {}
