import { Body, Controller, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '@/api/auth/auth.types.js';
import { CurrentUser } from '@/common/decorators/current-user.decorator.js';
import { Roles } from '@/common/decorators/roles.decorator.js';
import type { ComplaintView } from './complaints.types.js';
import { ComplaintsService } from './complaints.service.js';
import { CreateComplaintDto } from './dto/create-complaint.dto.js';

@ApiTags('orders')
@ApiBearerAuth()
@Roles('CLIENT')
@Controller('orders')
export class ComplaintsController {
  constructor(private readonly complaints: ComplaintsService) {}

  @Post(':id/complaint')
  create(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateComplaintDto,
  ): Promise<ComplaintView> {
    return this.complaints.create(user, id, dto);
  }
}
