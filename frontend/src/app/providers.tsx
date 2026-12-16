'use client';

import { QueryClientProvider } from '@tanstack/react-query';
import { ReactQueryDevtools } from '@tanstack/react-query-devtools';
import { useTranslations } from 'next-intl';
import { ThemeProvider } from 'next-themes';
import { useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { Toaster } from '@/components/ui/sonner';
import { SessionBootstrap } from '@/features/auth/components/SessionBootstrap';
import { toApiError } from '@/shared/api/api-error';
import { createQueryClient } from '@/shared/lib/query-client';

export function Providers({ children }: { children: ReactNode }) {
  const t = useTranslations('errors');
  const [queryClient] = useState(() =>
    createQueryClient((error) => {
      if (toApiError(error).code === 'NETWORK') toast.error(t('NETWORK'), { id: 'network-error' });
    }),
  );

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
        <SessionBootstrap />
        {children}
        <Toaster richColors />
      </ThemeProvider>
      <ReactQueryDevtools initialIsOpen={false} buttonPosition="bottom-left" />
    </QueryClientProvider>
  );
}
