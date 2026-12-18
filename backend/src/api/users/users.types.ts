import type { PublicUser } from '@/api/auth/auth.types.js';

export type AdminUserView = PublicUser & { createdAt: string; ordersCount: number };
