import type { ComplaintReason, ComplaintStatus } from '@/generated/prisma/client.js';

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
