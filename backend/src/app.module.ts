import { randomUUID } from 'node:crypto';
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD, Reflector } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { LoggerModule } from 'nestjs-pino';
import { AdminComplaintsModule } from '@/api/admin-complaints/admin-complaints.module.js';
import { AdminOrdersModule } from '@/api/admin-orders/admin-orders.module.js';
import { AdminStatsModule } from '@/api/admin-stats/admin-stats.module.js';
import { AuthModule } from '@/api/auth/auth.module.js';
import { ComplaintsModule } from '@/api/complaints/complaints.module.js';
import { CourierShiftModule } from '@/api/courier-shift/courier-shift.module.js';
import { CourierOrdersModule } from '@/api/courier-orders/courier-orders.module.js';
import { DispatchModule } from '@/api/dispatch/dispatch.module.js';
import { RealtimeModule } from '@/api/realtime/realtime.module.js';
import { CabinetOrdersModule } from '@/api/cabinet-orders/cabinet-orders.module.js';
import { CabinetMenuModule } from '@/api/cabinet-menu/cabinet-menu.module.js';
import { CabinetRestaurantModule } from '@/api/cabinet-restaurant/cabinet-restaurant.module.js';
import { FxModule } from '@/api/fx/fx.module.js';
import { GeoModule } from '@/api/geo/geo.module.js';
import { HealthModule } from '@/api/health/health.module.js';
import { OrdersModule } from '@/api/orders/orders.module.js';
import { RestaurantsModule } from '@/api/restaurants/restaurants.module.js';
import { UsersModule } from '@/api/users/users.module.js';
import { STRICT_THROTTLE_KEY } from '@/common/decorators/strict-throttle.decorator.js';
import { JwtAuthGuard } from '@/common/guards/jwt-auth.guard.js';
import { RolesGuard } from '@/common/guards/roles.guard.js';
import { validateEnv } from '@/config/env.validation.js';
import { PrismaModule } from '@/infra/prisma/prisma.module.js';
import { QueueModule } from '@/infra/queue/queue.module.js';
import { RedisThrottlerStorage } from '@/infra/redis/redis-throttler.storage.js';
import { RedisModule } from '@/infra/redis/redis.module.js';
import { RedisService } from '@/infra/redis/redis.service.js';
import { StorageModule } from '@/infra/storage/storage.module.js';
import { StripeModule } from '@/infra/stripe/stripe.module.js';

const REQUEST_ID_PATTERN = /^[\w-]{1,128}$/;
const reflector = new Reflector();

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
    StorageModule,
    StripeModule,
    QueueModule,
    ThrottlerModule.forRootAsync({
      inject: [ConfigService, RedisService],
      useFactory: (config: ConfigService, redis: RedisService) => ({
        throttlers: [
          { name: 'default', ttl: 60_000, limit: config.getOrThrow<number>('THROTTLE_LIMIT') },
          {
            name: 'strict',
            ttl: 60_000,
            limit: config.getOrThrow<number>('AUTH_THROTTLE_LIMIT'),
            skipIf: (context) =>
              !reflector.getAllAndOverride<boolean>(STRICT_THROTTLE_KEY, [context.getHandler(), context.getClass()]),
          },
        ],
        storage: new RedisThrottlerStorage(redis),
      }),
    }),
    HealthModule,
    AuthModule,
    UsersModule,
    AdminOrdersModule,
    AdminStatsModule,
    ComplaintsModule,
    AdminComplaintsModule,
    RestaurantsModule,
    CabinetRestaurantModule,
    CabinetMenuModule,
    CabinetOrdersModule,
    RealtimeModule,
    CourierShiftModule,
    DispatchModule,
    CourierOrdersModule,
    OrdersModule,
    GeoModule,
    FxModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
})
export class AppModule {}
