import type { ComplaintReason } from '@/entities/complaint/complaint.types';

export type ComplaintStatus = 'OPEN' | 'RESOLVED' | 'REJECTED';

export type ComplaintView = {
  id: string;
  orderId: string;
  reason: ComplaintReason;
  text: string;
  status: ComplaintStatus;
  resolution: string | null;
  createdAt: string;
  resolvedAt: string | null;
};

export type AdminComplaintRow = ComplaintView & {
  order: { id: string; number: number; total: number; refundedTotal: number; restaurant: { id: string; name: string } };
  client: { id: string; name: string; email: string };
};

export type AdminComplaintsListParams = { status?: ComplaintStatus; cursor?: string };

export type AdminComplaintsPage = { items: AdminComplaintRow[]; nextCursor: string | null };

export type ResolveComplaintRequest = {
  status: Extract<ComplaintStatus, 'RESOLVED' | 'REJECTED'>;
  resolution: string;
  refundAmount?: number;
};
