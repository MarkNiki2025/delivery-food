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

export function safeRedirectPath(value: string | null): string | null {
  if (!value || !value.startsWith('/') || value.startsWith('//')) return null;
  return value;
}
