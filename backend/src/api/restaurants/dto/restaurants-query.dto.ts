import { Type } from 'class-transformer';
import { IsBooleanString, IsEnum, IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { Cuisine } from '@/generated/prisma/enums.js';
import type { RestaurantsSort } from '../restaurants.types.js';
import { PointQueryDto } from './point-query.dto.js';

export class RestaurantsQueryDto extends PointQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  @IsOptional()
  @IsEnum(Cuisine)
  cuisine?: Cuisine;

  @IsOptional()
  @IsBooleanString()
  openNow?: 'true' | 'false';

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(10)
  @Max(120)
  maxEta?: number;

  @IsOptional()
  @IsIn(['distance', 'rating'])
  sort?: RestaurantsSort;

  @IsOptional()
  @IsString()
  @MaxLength(512)
  cursor?: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit: number = 20;
}
