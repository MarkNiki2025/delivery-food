import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { CursorQueryDto } from '@/common/pagination/cursor-query.dto.js';
import type { Role } from '@/generated/prisma/client.js';

const ROLES: Role[] = ['CLIENT', 'RESTAURANT', 'COURIER', 'ADMIN'];

export class ListUsersDto extends CursorQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  @IsOptional()
  @IsIn(ROLES)
  role?: Role;
}
