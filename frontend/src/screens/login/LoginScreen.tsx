'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslations } from 'next-intl';
import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useLogin } from '@/features/auth/hooks/useLogin';
import { Link } from '@/i18n/navigation';
import { toApiError } from '@/shared/api/api-error';

export function LoginScreen() {
  const t = useTranslations('auth');
  const tErrors = useTranslations('errors');
  const login = useLogin();

  const schema = useMemo(
    () =>
      z.object({
        email: z.email({ error: t('validation.email') }),
        password: z.string().min(8, { error: t('validation.passwordMin') }),
      }),
    [t],
  );

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema) });

  const serverError = login.error ? toApiError(login.error) : null;

  return (
    <main className="mx-auto flex max-w-sm flex-col px-4 py-12">
      <Card>
        <CardHeader>
          <CardTitle>
            <h1 className="text-xl">{t('loginTitle')}</h1>
          </CardTitle>
          <CardDescription>
            {t('noAccount')}{' '}
            <Link href="/register" className="text-primary underline-offset-4 hover:underline">
              {t('register')}
            </Link>
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form noValidate className="flex flex-col gap-4" onSubmit={handleSubmit((values) => login.mutate(values))}>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="email">{t('email')}</Label>
              <Input
                id="email"
                type="email"
                autoComplete="email"
                aria-invalid={!!errors.email}
                aria-describedby={errors.email ? 'email-error' : undefined}
                {...register('email')}
              />
              {errors.email && (
                <p id="email-error" className="text-sm text-destructive">
                  {errors.email.message}
                </p>
              )}
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="password">{t('password')}</Label>
              <Input
                id="password"
                type="password"
                autoComplete="current-password"
                aria-invalid={!!errors.password}
                aria-describedby={errors.password ? 'password-error' : undefined}
                {...register('password')}
              />
              {errors.password && (
                <p id="password-error" className="text-sm text-destructive">
                  {errors.password.message}
                </p>
              )}
            </div>
            {serverError && (
              <p role="alert" className="text-sm text-destructive">
                {tErrors(serverError.code)}
              </p>
            )}
            <Button type="submit" size="lg" disabled={login.isPending}>
              {t('login')}
            </Button>
          </form>
        </CardContent>
      </Card>
    </main>
  );
}
