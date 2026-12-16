import { HttpStatus, INestApplication, ValidationError, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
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

export function configureApp(app: INestApplication): void {
  const config = app.get(ConfigService);

  app.useLogger(app.get(Logger));
  app.use(cookieParser());
  app.enableCors({ origin: config.getOrThrow<string>('FRONTEND_URL'), credentials: true });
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
