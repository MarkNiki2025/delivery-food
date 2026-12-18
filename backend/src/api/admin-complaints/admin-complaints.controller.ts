import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '@/api/auth/auth.types.js';
import type { ComplaintView } from '@/api/complaints/complaints.types.js';
import { CurrentUser } from '@/common/decorators/current-user.decorator.js';
import { Roles } from '@/common/decorators/roles.decorator.js';
import type { CursorPage } from '@/common/pagination/cursor.js';
import type { AdminComplaintRow } from './admin-complaints.types.js';
import { AdminComplaintsService } from './admin-complaints.service.js';
import { ListAdminComplaintsDto } from './dto/list-admin-complaints.dto.js';
import { ResolveComplaintDto } from './dto/resolve-complaint.dto.js';

@ApiTags('admin')
@ApiBearerAuth()
@Roles('ADMIN')
@Controller('admin/complaints')
export class AdminComplaintsController {
  constructor(private readonly adminComplaints: AdminComplaintsService) {}

  @Get()
  list(@Query() query: ListAdminComplaintsDto): Promise<CursorPage<AdminComplaintRow>> {
    return this.adminComplaints.list(query);
  }

  @Post(':id/resolve')
  @HttpCode(HttpStatus.OK)
  resolve(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ResolveComplaintDto,
  ): Promise<ComplaintView> {
    return this.adminComplaints.resolve(user, id, dto);
  }
}
