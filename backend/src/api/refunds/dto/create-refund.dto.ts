import { IsInt, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';

export class CreateRefundDto {
  @IsInt()
  @Min(1)
  @Max(10_000_000)
  amount: number;

  @IsString()
  @MinLength(1)
  @MaxLength(500)
  reason: string;
}
