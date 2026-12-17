import { api } from '@/shared/api/api';
import type { FxRates } from './fx.types';

export async function getFxRates(): Promise<FxRates> {
  const { data } = await api.get<FxRates>('/fx/rates');
  return data;
}
