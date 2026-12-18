export type AdminStatsDays = 7 | 30 | 90;

export type AdminStatsView = {
  totals: { revenue: number; orders: number; avgCheck: number; refunded: number; cancelRate: number };
  daily: { date: string; revenue: number; orders: number }[];
  byRestaurant: { restaurantId: string; name: string; revenue: number; orders: number }[];
  byHour: { hour: number; orders: number }[];
};
