import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Public } from '@/common/decorators/public.decorator.js';
import type { CursorPage } from '@/common/pagination/cursor.js';
import { CatalogService } from './catalog.service.js';
import { CatalogQueryDto } from './dto/catalog-query.dto.js';
import { RestaurantQueryDto } from './dto/restaurant-query.dto.js';
import type { CatalogCard, RestaurantDetails } from './restaurants.types.js';

@ApiTags('restaurants')
@Public()
@Controller('restaurants')
export class CatalogController {
  constructor(private readonly catalog: CatalogService) {}

  @Get()
  list(@Query() query: CatalogQueryDto): Promise<CursorPage<CatalogCard>> {
    return this.catalog.list(query);
  }

  @Get(':slug')
  details(@Param('slug') slug: string, @Query() query: RestaurantQueryDto): Promise<RestaurantDetails> {
    return this.catalog.details(slug, query);
  }
}
