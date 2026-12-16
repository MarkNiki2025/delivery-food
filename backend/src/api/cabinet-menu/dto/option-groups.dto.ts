import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsInt,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

export class OptionDto {
  @IsString()
  @MinLength(1)
  @MaxLength(60)
  name: string;

  @IsInt()
  @Min(0)
  @Max(1_000_000)
  priceDelta: number;
}

export class OptionGroupDto {
  @IsString()
  @MinLength(1)
  @MaxLength(60)
  name: string;

  @IsBoolean()
  isRequired: boolean;

  @IsInt()
  @Min(0)
  @Max(20)
  minSelect: number;

  @IsInt()
  @Min(1)
  @Max(20)
  maxSelect: number;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => OptionDto)
  options: OptionDto[];
}

export class ReplaceOptionGroupsDto {
  @IsArray()
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => OptionGroupDto)
  groups: OptionGroupDto[];
}
