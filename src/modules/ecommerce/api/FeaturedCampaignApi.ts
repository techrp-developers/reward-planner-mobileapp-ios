import { Platform } from 'react-native';
import api from '../../common/auth/api/axios';
import { isProductAvailable } from './CollectionProductsApi';
import { normalizeProduct } from '../utils/normalizeProduct';

export type FeaturedCampaign = {
  campaign_id: number;
  title: string;
  cta_text?: string;
  background?: { type?: string; color?: string; colors?: string[]; image?: string; image_url?: string; url?: string };
};

export const normalizeFeaturedProducts = (items: unknown) => {
  if (!Array.isArray(items)) return [];
  const seen = new Set<string>();
  return items.flatMap((item: any) => {
    const id = item?.product_id ?? item?.id;
    if (id == null || String(id).trim() === '') return [];
    const numericId = Number(id);
    if (Platform.OS === 'ios' && (!/^\d+$/.test(String(id).trim()) || !Number.isSafeInteger(numericId) || numericId <= 0 || !isProductAvailable(item))) return [];
    const key = Platform.OS === 'ios' ? String(numericId) : String(id);
    if (seen.has(key)) return [];
    seen.add(key);
    return [normalizeProduct({ ...item, id })];
  });
};

export async function fetchActiveFeaturedCampaign(): Promise<{ campaign: FeaturedCampaign | null; products: any[] }> {
  const { data } = await api.get('/v1/campaigns/home/featured');
  const body = data?.data ?? data;
  const campaign = body?.campaign ?? (body?.campaign_id != null ? body : null);
  const products = body?.products ?? data?.products ?? campaign?.products ?? [];
  if (!campaign) return { campaign: null, products: [] };
  const campaignId = Number(campaign.campaign_id);
  if (!Number.isFinite(campaignId) || campaignId <= 0) throw new Error('Invalid featured campaign ID');
  return { campaign: { ...campaign, campaign_id: campaignId }, products: normalizeFeaturedProducts(products).slice(0, 10) };
}

export async function fetchFeaturedCampaignProducts(campaignId: number, page: number) {
  const { data } = await api.get(`/v1/campaigns/${campaignId}/featured-products/public`, { params: { page, limit: 20 } });
  const body = data?.data ?? data;
  const raw = Array.isArray(body) ? body : body?.products ?? body?.items ?? data?.products;
  if (!Array.isArray(raw)) throw new Error('Invalid featured campaign products response');
  const pagination = body?.pagination ?? data?.pagination ?? body;
  const hasMore = typeof pagination?.has_more === 'boolean' ? pagination.has_more
    : typeof pagination?.hasMore === 'boolean' ? pagination.hasMore
    : Number.isFinite(Number(pagination?.total_pages)) ? page < Number(pagination.total_pages)
    : raw.length === 20;
  return { products: normalizeFeaturedProducts(raw), nextPage: hasMore ? page + 1 : undefined };
}
