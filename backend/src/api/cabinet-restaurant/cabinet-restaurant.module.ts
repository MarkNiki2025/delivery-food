import { Module } from '@nestjs/common';
import { RestaurantsModule } from '@/api/restaurants/restaurants.module.js';
import { CabinetRestaurantController } from './cabinet-restaurant.controller.js';
import { CabinetRestaurantService } from './cabinet-restaurant.service.js';

@Module({
  imports: [RestaurantsModule],
  controllers: [CabinetRestaurantController],
  providers: [CabinetRestaurantService],
  exports: [CabinetRestaurantService],
})
export class CabinetRestaurantModule {}
