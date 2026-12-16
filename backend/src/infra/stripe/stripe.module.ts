import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { StripeService } from './stripe.service.js';

@Global()
@Module({
  providers: [
    {
      provide: StripeService,
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        new StripeService(
          config.getOrThrow<string>('STRIPE_SECRET_KEY'),
          config.getOrThrow<string>('STRIPE_WEBHOOK_SECRET'),
        ),
    },
  ],
  exports: [StripeService],
})
export class StripeModule {}
