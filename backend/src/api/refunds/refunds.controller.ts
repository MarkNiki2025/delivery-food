import { Body, Controller, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '@/api/auth/auth.types.js';
import { CurrentUser } from '@/common/decorators/current-user.decorator.js';
import { Roles } from '@/common/decorators/roles.decorator.js';
import { CreateRefundDto } from './dto/create-refund.dto.js';
import { type RefundView, RefundsService } from './refunds.service.js';

@ApiTags('admin')
@ApiBearerAuth()
@Controller('admin/orders')
export class RefundsController {
  constructor(private readonly refunds: RefundsService) {}

  @Post(':id/refunds')
  @Roles('ADMIN')
  create(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateRefundDto,
  ): Promise<RefundView> {
    return this.refunds.refund({ orderId: id, amount: dto.amount, reason: dto.reason, actor: user });
  }
}
