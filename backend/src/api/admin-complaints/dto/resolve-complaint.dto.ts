import { IsIn, IsInt, IsNotEmpty, IsOptional, IsString, MaxLength, Min } from 'class-validator';

export class ResolveComplaintDto {
  @IsIn(['RESOLVED', 'REJECTED'])
  status!: 'RESOLVED' | 'REJECTED';

  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  resolution!: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  refundAmount?: number;
}
