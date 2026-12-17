import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { RedisService } from '@/infra/redis/redis.service.js';
import { FxController } from './fx.controller.js';
import { FxService } from './fx.service.js';

const FRESH_TTL_SECONDS = 60 * 60;
const DEFAULT_NBU_URL = 'https://bank.gov.ua/NBU_Exchange/exchange_site';

@Module({
  controllers: [FxController],
  providers: [
    {
      provide: FxService,
      inject: [RedisService, ConfigService],
      useFactory: (redis: RedisService, config: ConfigService) =>
        new FxService(
          {
            get: (key) => redis.client.get(key),
            setFresh: async (key, value) => {
              await redis.client.set(key, value, 'EX', FRESH_TTL_SECONDS);
            },
            setLast: async (key, value) => {
              await redis.client.set(key, value);
            },
          },
          config.get<string>('NBU_API_URL') ?? DEFAULT_NBU_URL,
          (input, init) => fetch(input, init),
        ),
    },
  ],
  exports: [FxService],
})
export class FxModule {}
