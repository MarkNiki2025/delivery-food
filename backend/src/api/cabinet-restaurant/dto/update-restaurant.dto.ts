import { IsBoolean, IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';

export class UpdateRestaurantDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @IsOptional()
  @IsBoolean()
  isAcceptingOrders?: boolean;

  @IsOptional()
  @IsInt()
  @Min(5)
  @Max(120)
  avgPrepMinutes?: number;

  @IsOptional()
  @IsInt()
  @Min(500)
  @Max(20_000)
  deliveryRadiusM?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100_000)
  deliveryBaseFee?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100_000)
  deliveryPerKmFee?: number;
}
