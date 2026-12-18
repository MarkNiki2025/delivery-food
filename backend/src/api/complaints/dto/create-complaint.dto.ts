import { IsIn, IsNotEmpty, IsString, MaxLength } from 'class-validator';
import type { ComplaintReason } from '@/generated/prisma/client.js';

const REASONS: ComplaintReason[] = ['LATE', 'WRONG_ITEMS', 'COLD_FOOD', 'COURIER', 'OTHER'];

export class CreateComplaintDto {
  @IsIn(REASONS)
  reason!: ComplaintReason;

  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  text!: string;
}
