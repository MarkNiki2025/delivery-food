import { Body, Controller, Get, Patch, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '@/api/auth/auth.types.js';
import type { HoursRow } from '@/api/restaurants/opening-hours.js';
import type { RestaurantDetails } from '@/api/restaurants/restaurants.types.js';
import { CurrentUser } from '@/common/decorators/current-user.decorator.js';
import { Roles } from '@/common/decorators/roles.decorator.js';
import { ReplaceHoursDto } from './dto/replace-hours.dto.js';
import { UpdateRestaurantDto } from './dto/update-restaurant.dto.js';
import { RestaurantCabinetService } from './restaurant-cabinet.service.js';

@ApiTags('restaurant-cabinet')
@ApiBearerAuth()
@Roles('RESTAURANT')
@Controller('cabinet')
export class RestaurantCabinetController {
  constructor(private readonly cabinet: RestaurantCabinetService) {}

  @Get('restaurant')
  details(@CurrentUser() user: AuthUser): Promise<RestaurantDetails> {
    return this.cabinet.details(user.id);
  }

  @Patch('restaurant')
  update(@CurrentUser() user: AuthUser, @Body() dto: UpdateRestaurantDto): Promise<RestaurantDetails> {
    return this.cabinet.update(user.id, dto);
  }

  @Put('hours')
  replaceHours(@CurrentUser() user: AuthUser, @Body() dto: ReplaceHoursDto): Promise<HoursRow[]> {
    return this.cabinet.replaceHours(user.id, dto);
  }
}
