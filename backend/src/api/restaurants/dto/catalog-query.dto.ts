import { Type } from 'class-transformer';
import { IsBooleanString, IsEnum, IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { Cuisine } from '@/generated/prisma/enums.js';
import type { CatalogSort } from '../restaurants.types.js';
import { RestaurantQueryDto } from './restaurant-query.dto.js';

export class CatalogQueryDto extends RestaurantQueryDto {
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
  sort?: CatalogSort;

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
