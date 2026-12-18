import { api } from '@/shared/api/api';
import type { AdminUsersListParams, AdminUsersPage } from './admin-user.types';

export async function listAdminUsers(params: AdminUsersListParams): Promise<AdminUsersPage> {
  const { data } = await api.get<AdminUsersPage>('/admin/users', { params });
  return data;
}
