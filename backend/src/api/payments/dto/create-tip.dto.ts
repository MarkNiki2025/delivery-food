import { IsInt, Max, Min } from 'class-validator';

export class CreateTipDto {
  @IsInt()
  @Min(100)
  @Max(500_000)
  amount: number;
}
