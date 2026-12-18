import { api } from '@/shared/api/api';
import type { CourierEarningsView } from './courier-earnings.types';

export async function getCourierEarnings(): Promise<CourierEarningsView> {
  const { data } = await api.get<CourierEarningsView>('/courier/earnings');
  return data;
}
