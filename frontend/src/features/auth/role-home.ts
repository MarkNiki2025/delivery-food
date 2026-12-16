import type { Role } from './auth.types';

const ROLE_HOME: Record<Role, string> = {
  CLIENT: '/restaurants',
  RESTAURANT: '/restaurant/orders',
  COURIER: '/courier',
  ADMIN: '/admin/live',
};

export function roleHomePath(role: Role): string {
  return ROLE_HOME[role];
}

export function safeRedirectPath(value: string | null, origin: string): string | null {
  if (!value?.startsWith('/')) return null;
  try {
    const url = new URL(value, origin);
    if (url.origin !== origin) return null;
    return url.pathname + url.search + url.hash;
  } catch {
    return null;
  }
}
