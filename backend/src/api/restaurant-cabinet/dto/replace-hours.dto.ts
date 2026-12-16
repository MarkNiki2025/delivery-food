import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsInt, Max, Min, ValidateNested } from 'class-validator';

export class HoursRowDto {
  @IsInt()
  @Min(1)
  @Max(7)
  weekday: number;

  @IsInt()
  @Min(0)
  @Max(1439)
  opensAtMin: number;

  @IsInt()
  @Min(1)
  @Max(2880)
  closesAtMin: number;
}

export class ReplaceHoursDto {
  @IsArray()
  @ArrayMaxSize(21)
  @ValidateNested({ each: true })
  @Type(() => HoursRowDto)
  hours: HoursRowDto[];
}
