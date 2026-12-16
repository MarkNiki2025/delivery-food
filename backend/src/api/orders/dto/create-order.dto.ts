import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { QuoteDto } from './quote.dto.js';

export class CreateOrderDto extends QuoteDto {
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  addressText: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  addressApartment?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  addressComment?: string;
}
