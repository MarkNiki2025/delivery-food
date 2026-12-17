import { Transform } from 'class-transformer';
import { IsEnum, IsOptional } from 'class-validator';
import { CursorQueryDto } from '@/common/pagination/cursor-query.dto.js';
import { OrderStatus } from '@/generated/prisma/client.js';

export class ListOrdersDto extends CursorQueryDto {
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.split(',') : value))
  @IsEnum(OrderStatus, { each: true })
  status?: OrderStatus[];
}
