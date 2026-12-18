import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '@/api/auth/auth.types.js';
import { CurrentUser } from '@/common/decorators/current-user.decorator.js';
import { Roles } from '@/common/decorators/roles.decorator.js';
import type { CursorPage } from '@/common/pagination/cursor.js';
import type { AdminLiveView, AdminOrderDetails, AdminOrderRow } from './admin-orders.types.js';
import { AdminOrdersService } from './admin-orders.service.js';
import { CancelAdminOrderDto } from './dto/cancel-admin-order.dto.js';
import { ListAdminOrdersDto } from './dto/list-admin-orders.dto.js';

@ApiTags('admin')
@ApiBearerAuth()
@Roles('ADMIN')
@Controller('admin/orders')
export class AdminOrdersController {
  constructor(private readonly adminOrders: AdminOrdersService) {}

  @Get()
  list(@Query() query: ListAdminOrdersDto): Promise<CursorPage<AdminOrderRow>> {
    return this.adminOrders.list(query);
  }

  @Get('live')
  live(): Promise<AdminLiveView> {
    return this.adminOrders.live();
  }

  @Get(':id')
  details(@Param('id', ParseUUIDPipe) id: string): Promise<AdminOrderDetails> {
    return this.adminOrders.details(id);
  }

  @Post(':id/cancel')
  @HttpCode(HttpStatus.OK)
  cancel(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CancelAdminOrderDto,
  ): Promise<AdminOrderDetails> {
    return this.adminOrders.cancel(user, id, dto);
  }
}
