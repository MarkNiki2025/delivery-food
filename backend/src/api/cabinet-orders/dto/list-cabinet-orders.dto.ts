import { Transform } from 'class-transformer';
import { IsIn, IsOptional } from 'class-validator';
import { CursorQueryDto } from '@/common/pagination/cursor-query.dto.js';
import type { OrderStatus } from '@/generated/prisma/client.js';

const STATUSES: OrderStatus[] = ['PAID', 'ACCEPTED', 'PREPARING', 'READY', 'PICKED_UP', 'DELIVERED', 'CANCELLED', 'REJECTED'];

export class ListCabinetOrdersDto extends CursorQueryDto {
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.split(',') : value))
  @IsIn(STATUSES, { each: true })
  status?: OrderStatus[];
}
