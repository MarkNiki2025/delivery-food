import { api } from '@/shared/api/api';
import type { ComplaintRequest } from './complaint.types';

export async function submitComplaint(orderId: string, body: ComplaintRequest): Promise<void> {
  await api.post(`/orders/${encodeURIComponent(orderId)}/complaint`, body);
}
