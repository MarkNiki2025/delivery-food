import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Public } from '@/common/decorators/public.decorator.js';
import type { CursorPage } from '@/common/pagination/cursor.js';
import { RestaurantsService } from './restaurants.service.js';
import { RestaurantsQueryDto } from './dto/restaurants-query.dto.js';
import { PointQueryDto } from './dto/point-query.dto.js';
import type { RestaurantCard, RestaurantDetails } from './restaurants.types.js';

@ApiTags('restaurants')
@Public()
@Controller('restaurants')
export class RestaurantsController {
  constructor(private readonly restaurants: RestaurantsService) {}

  @Get()
  list(@Query() query: RestaurantsQueryDto): Promise<CursorPage<RestaurantCard>> {
    return this.restaurants.list(query);
  }

  @Get(':slug')
  details(@Param('slug') slug: string, @Query() query: PointQueryDto): Promise<RestaurantDetails> {
    return this.restaurants.details(slug, query);
  }
}
