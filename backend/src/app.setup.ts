import { resolve } from 'node:path';
import { HttpStatus, ValidationError, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import { Logger } from 'nestjs-pino';
import { AllExceptionsFilter } from '@/common/errors/all-exceptions.filter.js';
import { AppException } from '@/common/errors/app.exception.js';

function flattenValidationErrors(
  errors: ValidationError[],
  parent = '',
  result: Record<string, string[]> = {},
): Record<string, string[]> {
  for (const error of errors) {
    const path = parent ? `${parent}.${error.property}` : error.property;
    if (error.constraints) {
      result[path] = Object.values(error.constraints);
    }
    if (error.children?.length) {
      flattenValidationErrors(error.children, path, result);
    }
  }
  return result;
}

export function configureApp(app: NestExpressApplication): void {
  const config = app.get(ConfigService);

  app.useLogger(app.get(Logger));
  app.use(cookieParser());
  app.useStaticAssets(resolve(config.getOrThrow<string>('UPLOADS_DIR')), {
    prefix: '/uploads',
    index: false,
    maxAge: '1d',
  });
  const frontendOrigins = [
    config.getOrThrow<string>('FRONTEND_URL'),
    ...(config.get<string>('FRONTEND_ALLOWED_ORIGINS') ?? '')
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean),
  ];
  app.enableCors({ origin: frontendOrigins, credentials: true });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      exceptionFactory: (errors) =>
        new AppException('VALIDATION_FAILED', HttpStatus.BAD_REQUEST, flattenValidationErrors(errors)),
    }),
  );
  app.useGlobalFilters(new AllExceptionsFilter());

  const document = SwaggerModule.createDocument(
    app,
    new DocumentBuilder().setTitle('QuickBite API').setVersion('1.0').addBearerAuth().build(),
  );
  SwaggerModule.setup('docs', app, document);
}
