'use client';

import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { getMe } from '../auth.api';
import { useLogin } from '../hooks/useLogin';
import { useLogout } from '../hooks/useLogout';
import { useAuthStore } from '../model/auth.store';

export function DevSessionPanel() {
  const { status, user } = useAuthStore();
  const [password, setPassword] = useState('');
  const login = useLogin();
  const logout = useLogout();
  const me = useQuery({ queryKey: ['auth', 'me'], queryFn: getMe, enabled: status === 'authenticated' });

  return (
    <section className="mt-8 flex max-w-md flex-col gap-3 rounded-lg border p-4">
      <p>
        status: <b>{status}</b> {user && `· ${user.name} (${user.role})`}
      </p>
      {status !== 'authenticated' ? (
        <form
          className="flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            login.mutate({ email: 'olena@quickbite.test', password });
          }}
        >
          <Input type="password" placeholder="SEED_PASSWORD" value={password} onChange={(e) => setPassword(e.target.value)} />
          <Button type="submit" disabled={login.isPending}>
            Увійти як Олена
          </Button>
        </form>
      ) : (
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => me.refetch()}>
            GET /auth/me
          </Button>
          <Button variant="destructive" onClick={() => logout.mutate()}>
            Logout
          </Button>
        </div>
      )}
      {me.data && <pre className="text-xs">{JSON.stringify(me.data, null, 2)}</pre>}
    </section>
  );
}
