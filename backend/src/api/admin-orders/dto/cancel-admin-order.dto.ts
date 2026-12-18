import { IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

export class CancelAdminOrderDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  reason!: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  comment?: string;
}
