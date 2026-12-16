import type { Role } from '@/generated/prisma/client.js';

export type AuthUser = { id: string; role: Role };

export type PublicUser = {
  id: string;
  email: string;
  name: string;
  role: Role;
  locale: string;
};

export type AuthResponse = { accessToken: string; user: PublicUser };

export type Session = AuthResponse & { refreshToken: string; refreshExpiresAt: Date };
