import { IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { DISPLAY_CURRENCIES, type DisplayCurrency } from '@/api/fx/fx.service.js';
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

  @IsOptional()
  @IsIn(DISPLAY_CURRENCIES)
  displayCurrency?: DisplayCurrency;
}
