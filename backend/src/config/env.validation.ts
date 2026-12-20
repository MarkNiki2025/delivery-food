import { plainToInstance, Transform } from 'class-transformer';
import { IsBoolean, IsIn, IsInt, IsNotEmpty, IsOptional, IsString, IsUrl, Matches, Max, Min, validateSync } from 'class-validator';

class EnvironmentVariables {
  @IsIn(['development', 'production', 'test'])
  NODE_ENV: string = 'development';

  @IsUrl({ protocols: ['postgresql', 'postgres'], require_tld: false })
  DATABASE_URL: string;

  @IsUrl({ protocols: ['redis'], require_tld: false })
  REDIS_URL: string;

  @IsInt()
  @Min(1)
  @Max(65535)
  PORT: number;

  @IsUrl({ require_tld: false })
  FRONTEND_URL: string;

  @IsOptional()
  @IsString()
  FRONTEND_ALLOWED_ORIGINS?: string;

  @IsString()
  @IsNotEmpty()
  JWT_ACCESS_SECRET: string;

  @IsString()
  @IsNotEmpty()
  JWT_ACCESS_TTL: string;

  @IsInt()
  @Min(1)
  REFRESH_TTL_DAYS: number;

  @IsString()
  @IsNotEmpty()
  SEED_PASSWORD: string;

  @IsInt()
  @Min(1)
  THROTTLE_LIMIT: number = 120;

  @IsInt()
  @Min(1)
  AUTH_THROTTLE_LIMIT: number = 10;

  @IsString()
  @IsNotEmpty()
  UPLOADS_DIR: string = 'uploads';

  @IsUrl({ require_tld: false })
  PHOTON_URL: string = 'https://photon.komoot.io';

  @Matches(/^sk_test_\w+$/, { message: 'STRIPE_SECRET_KEY must be a test-mode key (sk_test_...)' })
  STRIPE_SECRET_KEY: string;

  @Matches(/^whsec_\w+$/, { message: 'STRIPE_WEBHOOK_SECRET must look like whsec_...' })
  STRIPE_WEBHOOK_SECRET: string;

  @Transform(({ obj }: { obj: Record<string, unknown> }) => {
    const raw = obj.PAYMENT_JOBS_ENABLED;
    return raw === undefined || raw === true || raw === 'true';
  })
  @IsBoolean()
  PAYMENT_JOBS_ENABLED: boolean = true;

  @Transform(({ obj }: { obj: Record<string, unknown> }) => {
    const raw = obj.COOKIE_SECURE;
    return raw === true || raw === 'true';
  })
  @IsBoolean()
  COOKIE_SECURE: boolean = false;

  @Transform(({ obj }: { obj: Record<string, unknown> }) => {
    const raw = obj.DISPATCH_JOBS_ENABLED;
    return raw === undefined || raw === true || raw === 'true';
  })
  @IsBoolean()
  DISPATCH_JOBS_ENABLED: boolean = true;

  @IsIn(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
  LOG_LEVEL: string = 'info';
}

export type Env = EnvironmentVariables;

export function validateEnv(config: Record<string, unknown>): EnvironmentVariables {
  const validated = plainToInstance(EnvironmentVariables, config, {
    enableImplicitConversion: true,
  });
  const errors = validateSync(validated, { skipMissingProperties: false });
  if (errors.length > 0) {
    const lines = errors.map(
      (error) => `${error.property}: ${Object.values(error.constraints ?? {}).join(', ')}`,
    );
    throw new Error(`Invalid environment variables:\n${lines.join('\n')}`);
  }
  return validated;
}
