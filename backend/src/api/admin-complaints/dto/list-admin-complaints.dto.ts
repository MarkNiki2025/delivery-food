import { IsIn, IsOptional } from 'class-validator';
import { CursorQueryDto } from '@/common/pagination/cursor-query.dto.js';
import type { ComplaintStatus } from '@/generated/prisma/client.js';

const STATUSES: ComplaintStatus[] = ['OPEN', 'RESOLVED', 'REJECTED'];

export class ListAdminComplaintsDto extends CursorQueryDto {
  @IsOptional()
  @IsIn(STATUSES)
  status?: ComplaintStatus;
}
