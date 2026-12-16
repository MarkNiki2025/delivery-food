import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Public } from '@/common/decorators/public.decorator.js';
import { GeoReverseDto } from './dto/geo-reverse.dto.js';
import { GeoSearchDto } from './dto/geo-search.dto.js';
import { type GeoResult, GeoService } from './geo.service.js';

@ApiTags('geo')
@Public()
@Throttle({ default: { limit: 30, ttl: 60_000 } })
@Controller('geo')
export class GeoController {
  constructor(private readonly geo: GeoService) {}

  @Get('search')
  search(@Query() query: GeoSearchDto): Promise<GeoResult> {
    return this.geo.search(query);
  }

  @Get('reverse')
  reverse(@Query() query: GeoReverseDto): Promise<GeoResult> {
    return this.geo.reverse(query);
  }
}
