export type CampaignFilters = { sort: 'featured' | 'price_low' | 'price_high' | 'rating'; };

export const defaultCampaignFilters: CampaignFilters = { sort: 'featured' };

export function campaignPrice(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}
