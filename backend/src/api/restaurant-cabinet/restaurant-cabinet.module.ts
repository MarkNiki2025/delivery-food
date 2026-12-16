import { Module } from '@nestjs/common';
import { RestaurantsModule } from '@/api/restaurants/restaurants.module.js';
import { MenuController } from './menu.controller.js';
import { MenuService } from './menu.service.js';
import { RestaurantCabinetController } from './restaurant-cabinet.controller.js';
import { RestaurantCabinetService } from './restaurant-cabinet.service.js';

@Module({
  imports: [RestaurantsModule],
  controllers: [RestaurantCabinetController, MenuController],
  providers: [RestaurantCabinetService, MenuService],
})
export class RestaurantCabinetModule {}
