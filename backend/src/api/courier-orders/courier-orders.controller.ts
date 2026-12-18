import { Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '@/api/auth/auth.types.js';
import type { OrderView } from '@/api/orders/orders.types.js';
import { CurrentUser } from '@/common/decorators/current-user.decorator.js';
import { Roles } from '@/common/decorators/roles.decorator.js';
import { CourierOrdersService } from './courier-orders.service.js';
import type { CourierEarningsView, CourierMeView } from './courier-orders.types.js';

@ApiTags('courier')
@ApiBearerAuth()
@Roles('COURIER')
@Controller('courier')
export class CourierOrdersController {
  constructor(private readonly courierOrders: CourierOrdersService) {}

  @Get('earnings')
  earnings(@CurrentUser() user: AuthUser): Promise<CourierEarningsView> {
    return this.courierOrders.earnings(user);
  }

  @Get('me')
  me(@CurrentUser() user: AuthUser): Promise<CourierMeView> {
    return this.courierOrders.me(user);
  }

  @Post('offers/:id/accept')
  @HttpCode(HttpStatus.OK)
  accept(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string): Promise<OrderView> {
    return this.courierOrders.accept(user, id);
  }

  @Post('offers/:id/decline')
  @HttpCode(HttpStatus.NO_CONTENT)
  decline(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.courierOrders.decline(user, id);
  }

  @Post('orders/:id/pick-up')
  @HttpCode(HttpStatus.OK)
  pickUp(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string): Promise<OrderView> {
    return this.courierOrders.pickUp(user, id);
  }

  @Post('orders/:id/deliver')
  @HttpCode(HttpStatus.OK)
  deliver(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string): Promise<OrderView> {
    return this.courierOrders.deliver(user, id);
  }
}
