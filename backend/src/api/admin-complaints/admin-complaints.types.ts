import type { ComplaintView } from '@/api/complaints/complaints.types.js';

export type AdminComplaintRow = ComplaintView & {
  order: { id: string; number: number; total: number; refundedTotal: number; restaurant: { id: string; name: string } };
  client: { id: string; name: string; email: string };
};
