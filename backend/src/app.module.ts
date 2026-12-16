import { randomUUID } from 'node:crypto';
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ThrottlerModule } from '@nestjs/throttler';
import { LoggerModule } from 'nestjs-pino';
import { AuthModule } from '@/api/auth/auth.module.js';
import { HealthModule } from '@/api/health/health.module.js';
import { validateEnv } from '@/config/env.validation.js';
import { PrismaModule } from '@/infra/prisma/prisma.module.js';
import { RedisThrottlerStorage } from '@/infra/redis/redis-throttler.storage.js';
import { RedisModule } from '@/infra/redis/redis.module.js';
import { RedisService } from '@/infra/redis/redis.service.js';

const REQUEST_ID_PATTERN = /^[\w-]{1,128}$/;

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
    LoggerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        pinoHttp: {
          level: config.getOrThrow<string>('LOG_LEVEL'),
          genReqId: (req, res) => {
            const header = req.headers['x-request-id'];
            const id =
              typeof header === 'string' && REQUEST_ID_PATTERN.test(header) ? header : randomUUID();
            res.setHeader('x-request-id', id);
            return id;
          },
          customProps: (req) => ({ requestId: req.id }),
          redact: ['req.headers.authorization', 'req.headers.cookie', 'res.headers["set-cookie"]'],
          transport:
            config.get('NODE_ENV') === 'development'
              ? { target: 'pino-pretty', options: { singleLine: true } }
              : undefined,
        },
      }),
    }),
    PrismaModule,
    RedisModule,
    ThrottlerModule.forRootAsync({
      inject: [ConfigService, RedisService],
      useFactory: (config: ConfigService, redis: RedisService) => ({
        throttlers: [{ ttl: 60_000, limit: config.getOrThrow<number>('THROTTLE_LIMIT') }],
        storage: new RedisThrottlerStorage(redis),
      }),
    }),
    HealthModule,
    AuthModule,
  ],
})
export class AppModule {}
