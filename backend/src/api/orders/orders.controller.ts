import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '@/api/auth/auth.types.js';
import { CurrentUser } from '@/common/decorators/current-user.decorator.js';
import { Roles } from '@/common/decorators/roles.decorator.js';
import { QuoteDto } from './dto/quote.dto.js';
import type { Quote } from './orders.types.js';
import { PricingService } from './pricing.service.js';

@ApiTags('orders')
@ApiBearerAuth()
@Controller('orders')
export class OrdersController {
  constructor(private readonly pricing: PricingService) {}

  @Post('quote')
  @Roles('CLIENT')
  @HttpCode(HttpStatus.OK)
  quote(@CurrentUser() user: AuthUser, @Body() dto: QuoteDto): Promise<Quote> {
    return this.pricing.quote(user.id, dto);
  }
}
