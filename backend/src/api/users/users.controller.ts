import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { PublicUser } from '@/api/auth/auth.types.js';
import { Roles } from '@/common/decorators/roles.decorator.js';
import type { CursorPage } from '@/common/pagination/cursor.js';
import { CursorQueryDto } from '@/common/pagination/cursor-query.dto.js';
import { UsersService } from './users.service.js';

@ApiTags('users')
@ApiBearerAuth()
@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  @Roles('ADMIN')
  list(@Query() query: CursorQueryDto): Promise<CursorPage<PublicUser>> {
    return this.users.list(query);
  }
}
