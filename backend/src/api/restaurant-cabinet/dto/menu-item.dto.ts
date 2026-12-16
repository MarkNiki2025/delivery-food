import { PartialType } from '@nestjs/swagger';
import { IsInt, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, MinLength } from 'class-validator';

const UPLOADED_IMAGE = /^\/uploads\/[0-9a-f-]{36}\.webp$/;

export class CreateMenuItemDto {
  @IsUUID()
  categoryId: string;

  @IsString()
  @MinLength(1)
  @MaxLength(100)
  name: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @IsInt()
  @Min(1)
  @Max(10_000_000)
  price: number;

  @IsOptional()
  @Matches(UPLOADED_IMAGE, { message: 'imageUrl must point to an uploaded image' })
  imageUrl?: string;
}

export class UpdateMenuItemDto extends PartialType(CreateMenuItemDto) {}
