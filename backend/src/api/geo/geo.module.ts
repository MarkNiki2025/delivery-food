import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { RedisService } from '@/infra/redis/redis.service.js';
import { GeoController } from './geo.controller.js';
import { GeoService } from './geo.service.js';

const CACHE_TTL_SECONDS = 24 * 60 * 60;

@Module({
  controllers: [GeoController],
  providers: [
    {
      provide: GeoService,
      inject: [RedisService, ConfigService],
      useFactory: (redis: RedisService, config: ConfigService) =>
        new GeoService(
          {
            get: (key) => redis.client.get(key),
            set: async (key, value) => {
              await redis.client.set(key, value, 'EX', CACHE_TTL_SECONDS);
            },
          },
          config.getOrThrow<string>('PHOTON_URL'),
          (input, init) => fetch(input, init),
        ),
    },
  ],
})
export class GeoModule {}
