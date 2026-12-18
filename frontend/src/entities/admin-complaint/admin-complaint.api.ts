import { api } from '@/shared/api/api';
import type {
  AdminComplaintsListParams,
  AdminComplaintsPage,
  ComplaintView,
  ResolveComplaintRequest,
} from './admin-complaint.types';

export async function listAdminComplaints(params: AdminComplaintsListParams): Promise<AdminComplaintsPage> {
  const { data } = await api.get<AdminComplaintsPage>('/admin/complaints', { params });
  return data;
}

export async function resolveAdminComplaint(id: string, body: ResolveComplaintRequest): Promise<ComplaintView> {
  const { data } = await api.post<ComplaintView>(`/admin/complaints/${encodeURIComponent(id)}/resolve`, body);
  return data;
}
