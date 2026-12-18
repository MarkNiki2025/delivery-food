export const COMPLAINT_REASONS = ['LATE', 'WRONG_ITEMS', 'COLD_FOOD', 'COURIER', 'OTHER'] as const;
export type ComplaintReason = (typeof COMPLAINT_REASONS)[number];

export type ComplaintRequest = { reason: ComplaintReason; text: string };
