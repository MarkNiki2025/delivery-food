import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Roles } from '@/common/decorators/roles.decorator.js';
import { AdminStatsService } from './admin-stats.service.js';
import type { AdminStatsView } from './admin-stats.types.js';
import { AdminStatsQueryDto } from './dto/admin-stats-query.dto.js';
import { Public } from '@prisma/client/runtime/client';

@ApiTags('admin')
@ApiBearerAuth()
@Roles('ADMIN')
@Controller('admin/stats')
export class AdminStatsController {
  constructor(private readonly adminStats: AdminStatsService) {}

  @Get()
  stats(@Query() query: AdminStatsQueryDto): Promise<AdminStatsView> {
    return this.adminStats.stats(query.days);
  }
}
