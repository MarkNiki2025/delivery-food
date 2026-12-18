import { Module } from '@nestjs/common';
import { RefundsModule } from '@/api/refunds/refunds.module.js';
import { AdminComplaintsController } from './admin-complaints.controller.js';
import { AdminComplaintsService } from './admin-complaints.service.js';

@Module({
  imports: [RefundsModule],
  controllers: [AdminComplaintsController],
  providers: [AdminComplaintsService],
})
export class AdminComplaintsModule {}
