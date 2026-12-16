import { Type } from 'class-transformer';
import { IsNumber, Max, Min, ValidateIf } from 'class-validator';

const hasPoint = (query: RestaurantQueryDto) => query.lat !== undefined || query.lng !== undefined;

export class RestaurantQueryDto {
  @ValidateIf(hasPoint)
  @Type(() => Number)
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(-90)
  @Max(90)
  lat?: number;

  @ValidateIf(hasPoint)
  @Type(() => Number)
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(-180)
  @Max(180)
  lng?: number;
}
