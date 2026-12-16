'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslations } from 'next-intl';
import { useMemo } from 'react';
import { useForm, type FieldError, type UseFormRegisterReturn } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useRegister } from '@/features/auth/hooks/useRegister';
import { Link } from '@/i18n/navigation';
import { toApiError } from '@/shared/api/api-error';

const FIELDS = ['name', 'email', 'password', 'confirmPassword'] as const;

type FieldName = (typeof FIELDS)[number];

type FormFieldProps = {
  id: FieldName;
  label: string;
  type: string;
  autoComplete: string;
  error?: FieldError;
  registration: UseFormRegisterReturn;
};

function FormField({ id, label, type, autoComplete, error, registration }: FormFieldProps) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        type={type}
        autoComplete={autoComplete}
        aria-invalid={!!error}
        aria-describedby={error ? `${id}-error` : undefined}
        {...registration}
      />
      {error && (
        <p id={`${id}-error`} className="text-sm text-destructive">
          {error.message}
        </p>
      )}
    </div>
  );
}

function isFieldName(value: string): value is FieldName {
  return (FIELDS as readonly string[]).includes(value);
}

export function RegisterScreen() {
  const t = useTranslations('auth');
  const tErrors = useTranslations('errors');
  const registerUser = useRegister();

  const schema = useMemo(
    () =>
      z
        .object({
          name: z.string().trim().min(2, { error: t('validation.nameLength') }).max(60, { error: t('validation.nameLength') }),
          email: z.email({ error: t('validation.email') }),
          password: z
            .string()
            .min(8, { error: t('validation.passwordMin') })
            .max(72, { error: t('validation.passwordMax') }),
          confirmPassword: z.string(),
        })
        .refine((values) => values.password === values.confirmPassword, {
          path: ['confirmPassword'],
          error: t('validation.passwordsMismatch'),
        }),
    [t],
  );

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema) });

  const serverError = registerUser.error ? toApiError(registerUser.error) : null;
  const showServerError = serverError && serverError.code !== 'VALIDATION_FAILED';

  const onSubmit = handleSubmit(({ name, email, password }) =>
    registerUser.mutate(
      { name, email, password },
      {
        onError: (error) => {
          const apiError = toApiError(error);
          if (apiError.code === 'EMAIL_TAKEN') {
            setError('email', { message: tErrors('EMAIL_TAKEN') });
          }
          if (apiError.code === 'VALIDATION_FAILED' && apiError.details && typeof apiError.details === 'object') {
            Object.keys(apiError.details)
              .filter(isFieldName)
              .forEach((field) => setError(field, { message: t('validation.invalid') }));
          }
        },
      },
    ),
  );

  return (
    <main className="mx-auto flex max-w-sm flex-col px-4 py-12">
      <Card>
        <CardHeader>
          <CardTitle>
            <h1 className="text-xl">{t('registerTitle')}</h1>
          </CardTitle>
          <CardDescription>
            {t('haveAccount')}{' '}
            <Link href="/login" className="text-primary underline-offset-4 hover:underline">
              {t('login')}
            </Link>
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form noValidate className="flex flex-col gap-4" onSubmit={onSubmit}>
            <FormField id="name" label={t('name')} type="text" autoComplete="name" error={errors.name} registration={register('name')} />
            <FormField id="email" label={t('email')} type="email" autoComplete="email" error={errors.email} registration={register('email')} />
            <FormField
              id="password"
              label={t('password')}
              type="password"
              autoComplete="new-password"
              error={errors.password}
              registration={register('password')}
            />
            <FormField
              id="confirmPassword"
              label={t('confirmPassword')}
              type="password"
              autoComplete="new-password"
              error={errors.confirmPassword}
              registration={register('confirmPassword')}
            />
            {showServerError && serverError.code !== 'EMAIL_TAKEN' && (
              <p role="alert" className="text-sm text-destructive">
                {tErrors(serverError.code)}
              </p>
            )}
            <Button type="submit" size="lg" disabled={registerUser.isPending}>
              {t('register')}
            </Button>
          </form>
        </CardContent>
      </Card>
    </main>
  );
}
