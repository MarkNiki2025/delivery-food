import { Type } from 'class-transformer';
import { IsIn } from 'class-validator';

export class AdminStatsQueryDto {
  @Type(() => Number)
  @IsIn([7, 30, 90])
  days: number = 7;
}
