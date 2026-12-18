import type { Role } from '@/features/auth/auth.types';

export type AdminUsersFilterState = { q: string; role: Role | null };
