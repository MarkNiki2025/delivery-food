import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Roles } from '@/common/decorators/roles.decorator.js';
import type { CursorPage } from '@/common/pagination/cursor.js';
import { ListUsersDto } from './dto/list-users.dto.js';
import { UsersService } from './users.service.js';
import type { AdminUserView } from './users.types.js';

@ApiTags('users')
@ApiBearerAuth()
@Controller('admin/users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  @Roles('ADMIN')
  list(@Query() query: ListUsersDto): Promise<CursorPage<AdminUserView>> {
    return this.users.list(query);
  }
}
