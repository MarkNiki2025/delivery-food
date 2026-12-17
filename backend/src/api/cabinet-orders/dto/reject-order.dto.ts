import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

export const REJECT_REASONS = ['OUT_OF_STOCK', 'TOO_BUSY', 'CLOSING', 'OTHER'] as const;

export class RejectOrderDto {
  @IsIn(REJECT_REASONS)
  reason: (typeof REJECT_REASONS)[number];

  @IsOptional()
  @IsString()
  @MaxLength(300)
  comment?: string;
}
