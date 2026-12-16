import { Module } from '@nestjs/common';
import { CabinetRestaurantModule } from '@/api/cabinet-restaurant/cabinet-restaurant.module.js';
import { CabinetMenuController } from './cabinet-menu.controller.js';
import { CabinetMenuService } from './cabinet-menu.service.js';

@Module({
  imports: [CabinetRestaurantModule],
  controllers: [CabinetMenuController],
  providers: [CabinetMenuService],
})
export class CabinetMenuModule {}
