import { HttpStatus, Injectable } from '@nestjs/common';
import { RestaurantsService } from '@/api/restaurants/restaurants.service.js';
import { hasOverlappingHours, type HoursRow } from '@/api/restaurants/opening-hours.js';
import type { RestaurantDetails } from '@/api/restaurants/restaurants.types.js';
import { AppException } from '@/common/errors/app.exception.js';
import { PrismaService } from '@/infra/prisma/prisma.service.js';
import { ReplaceHoursDto } from './dto/replace-hours.dto.js';
import { UpdateRestaurantDto } from './dto/update-restaurant.dto.js';

@Injectable()
export class RestaurantCabinetService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly restaurants: RestaurantsService,
  ) {}

  async ownRestaurant(userId: string): Promise<{ id: string; slug: string }> {
    const restaurant = await this.prisma.restaurant.findUnique({
      where: { ownerId: userId },
      select: { id: true, slug: true },
    });
    if (!restaurant) throw new AppException('NOT_FOUND', HttpStatus.NOT_FOUND);
    return restaurant;
  }

  async details(userId: string): Promise<RestaurantDetails> {
    const { slug } = await this.ownRestaurant(userId);
    return this.restaurants.details(slug, {});
  }

  async update(userId: string, dto: UpdateRestaurantDto): Promise<RestaurantDetails> {
    const { id, slug } = await this.ownRestaurant(userId);
    await this.prisma.restaurant.update({ where: { id }, data: dto });
    return this.restaurants.details(slug, {});
  }

  async replaceHours(userId: string, dto: ReplaceHoursDto): Promise<HoursRow[]> {
    const { id } = await this.ownRestaurant(userId);
    if (dto.hours.some((row) => row.closesAtMin <= row.opensAtMin)) {
      throw new AppException('VALIDATION_FAILED', HttpStatus.BAD_REQUEST, {
        hours: ['closesAtMin must be after opensAtMin'],
      });
    }
    if (hasOverlappingHours(dto.hours)) {
      throw new AppException('VALIDATION_FAILED', HttpStatus.BAD_REQUEST, { hours: ['intervals must not overlap'] });
    }
    await this.prisma.$transaction([
      this.prisma.openingHours.deleteMany({ where: { restaurantId: id } }),
      this.prisma.openingHours.createMany({
        data: dto.hours.map(({ weekday, opensAtMin, closesAtMin }) => ({
          restaurantId: id,
          weekday,
          opensAtMin,
          closesAtMin,
        })),
      }),
    ]);
    const rows = await this.prisma.openingHours.findMany({
      where: { restaurantId: id },
      orderBy: [{ weekday: 'asc' }, { opensAtMin: 'asc' }],
      select: { weekday: true, opensAtMin: true, closesAtMin: true },
    });
    return rows;
  }
}
