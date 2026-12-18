import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Roles } from '@/common/decorators/roles.decorator.js';
import type { AdminLiveView } from './admin-orders.types.js';
import { AdminOrdersService } from './admin-orders.service.js';

@ApiTags('admin')
@ApiBearerAuth()
@Roles('ADMIN')
@Controller('admin/orders')
export class AdminOrdersController {
  constructor(private readonly adminOrders: AdminOrdersService) {}

  @Get('live')
  live(): Promise<AdminLiveView> {
    return this.adminOrders.live();
  }
}
