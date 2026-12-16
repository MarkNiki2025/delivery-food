import { IsString, MaxLength, MinLength } from 'class-validator';
import { PointQueryDto } from '@/api/restaurants/dto/point-query.dto.js';

export class GeoSearchDto extends PointQueryDto {
  @IsString()
  @MinLength(3)
  @MaxLength(100)
  q: string;
}
