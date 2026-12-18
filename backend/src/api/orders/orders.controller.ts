import { Body, Controller, Get, Headers, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, Query, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiTags } from '@nestjs/swagger';
import { isUUID } from 'class-validator';
import type { Response } from 'express';
import type { AuthUser } from '@/api/auth/auth.types.js';
import { PricingService } from '@/api/pricing/pricing.service.js';
import type { Quote } from '@/api/pricing/pricing.types.js';
import { CurrentUser } from '@/common/decorators/current-user.decorator.js';
import { Roles } from '@/common/decorators/roles.decorator.js';
import { AppException } from '@/common/errors/app.exception.js';
import type { CursorPage } from '@/common/pagination/cursor.js';
import { CreateOrderDto } from './dto/create-order.dto.js';
import { ListOrdersDto } from './dto/list-orders.dto.js';
import { QuoteDto } from './dto/quote.dto.js';
import { OrdersService } from './orders.service.js';
import type { OrderListItemView, OrderView, PlacedOrderView } from './orders.types.js';

@ApiTags('orders')
@ApiBearerAuth()
@Controller('orders')
export class OrdersController {
  constructor(
    private readonly pricing: PricingService,
    private readonly orders: OrdersService,
  ) {}

  @Post('quote')
  @Roles('CLIENT')
  @HttpCode(HttpStatus.OK)
  quote(@CurrentUser() user: AuthUser, @Body() dto: QuoteDto): Promise<Quote> {
    return this.pricing.quote(user.id, dto);
  }

  @Post()
  @Roles('CLIENT')
  @ApiHeader({ name: 'Idempotency-Key', required: true, description: 'UUID, one per checkout attempt' })
  async create(
    @CurrentUser() user: AuthUser,
    @Headers('idempotency-key') key: string | undefined,
    @Body() dto: CreateOrderDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<PlacedOrderView> {
    if (!key || !isUUID(key)) throw new AppException('IDEMPOTENCY_KEY_REQUIRED', HttpStatus.BAD_REQUEST);
    const { order, created } = await this.orders.create(user, key, dto);
    res.status(created ? HttpStatus.CREATED : HttpStatus.OK);
    return order;
  }

  @Post(':id/cancel')
  @Roles('CLIENT')
  @HttpCode(HttpStatus.OK)
  cancel(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string): Promise<OrderView> {
    return this.orders.cancel(user, id);
  }

  @Get()
  @Roles('CLIENT')
  list(@CurrentUser() user: AuthUser, @Query() query: ListOrdersDto): Promise<CursorPage<OrderListItemView>> {
    return this.orders.listOwn(user, query);
  }

  @Get(':id/track')
  track(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<{ points: { lat: number; lng: number }[] }> {
    return this.orders.track(user, id);
  }

  @Get(':id')
  findOne(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string): Promise<OrderView> {
    return this.orders.findVisible(user, id);
  }
}
