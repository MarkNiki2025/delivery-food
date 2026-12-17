import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '@/api/auth/auth.types.js';
import type { OrderView } from '@/api/orders/orders.types.js';
import { CurrentUser } from '@/common/decorators/current-user.decorator.js';
import { Roles } from '@/common/decorators/roles.decorator.js';
import type { CursorPage } from '@/common/pagination/cursor.js';
import { CabinetOrdersService } from './cabinet-orders.service.js';
import { ListCabinetOrdersDto } from './dto/list-cabinet-orders.dto.js';
import { RejectOrderDto } from './dto/reject-order.dto.js';

@ApiTags('cabinet')
@ApiBearerAuth()
@Roles('RESTAURANT')
@Controller('cabinet/orders')
export class CabinetOrdersController {
  constructor(private readonly cabinetOrders: CabinetOrdersService) {}

  @Get()
  list(@CurrentUser() user: AuthUser, @Query() query: ListCabinetOrdersDto): Promise<CursorPage<OrderView>> {
    return this.cabinetOrders.list(user, query);
  }

  @Post(':id/accept')
  @HttpCode(HttpStatus.OK)
  accept(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string): Promise<OrderView> {
    return this.cabinetOrders.accept(user, id);
  }

  @Post(':id/reject')
  @HttpCode(HttpStatus.OK)
  reject(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RejectOrderDto,
  ): Promise<OrderView> {
    return this.cabinetOrders.reject(user, id, dto);
  }

  @Post(':id/ready')
  @HttpCode(HttpStatus.OK)
  ready(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string): Promise<OrderView> {
    return this.cabinetOrders.ready(user, id);
  }
}
