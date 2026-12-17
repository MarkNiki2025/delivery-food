import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { AppModule } from '@/app.module.js';
import { configureApp } from '@/app.setup.js';
import { PrismaService } from '@/infra/prisma/prisma.service.js';
import { StripeService } from '@/infra/stripe/stripe.service.js';
import { createFakeStripe, type FakeStripe } from './fake-stripe.js';

type TestApp = { app: NestExpressApplication; prisma: PrismaService; stripe: FakeStripe };

export async function createTestApp(): Promise<TestApp> {
  const stripe = createFakeStripe();
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(StripeService)
    .useValue(stripe.service)
    .compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>({ bufferLogs: true, rawBody: true });
  configureApp(app);
  await app.init();
  return { app, prisma: app.get(PrismaService), stripe };
}
