import { Module } from '@nestjs/common';
import { AuthModule } from '@/api/auth/auth.module.js';
import { OrdersModule } from '@/api/orders/orders.module.js';
import { RealtimeGateway } from './realtime.gateway.js';
import { RealtimeService } from './realtime.service.js';

@Module({
  imports: [AuthModule, OrdersModule],
  providers: [RealtimeGateway, RealtimeService],
  exports: [RealtimeService],
})
export class RealtimeModule {}
