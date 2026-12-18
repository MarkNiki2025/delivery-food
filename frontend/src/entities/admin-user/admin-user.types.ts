import type { Role } from '@/features/auth/auth.types';

export type AdminUserRow = {
  id: string;
  email: string;
  name: string;
  role: Role;
  locale: string;
  createdAt: string;
  ordersCount: number;
};

export type AdminUsersListParams = { q?: string; role?: Role; cursor?: string };
export type AdminUsersPage = { items: AdminUserRow[]; nextCursor: string | null };
