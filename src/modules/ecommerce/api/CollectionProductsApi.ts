import { Platform } from 'react-native';
import { api } from '../../common/auth/api/axios';
import { normalizeProduct } from '../utils/normalizeProduct';

export const collectionProductsQueryKey = (ids: string[]) =>
  ['ecommerce', 'collection-products', ids.join(',')] as const;

export const isProductAvailable = (product: any) => {
  const disabled = (value: unknown) => value === false || value === 0 || value === '0' || value === 'false';
  return !disabled(product?.is_active) && !disabled(product?.is_available);
};

export const getCollectionProducts = async (ids: string[], validate = Platform.OS === 'ios') => {
  // Keep each request within the existing collection limit without truncating a banner.
  const batches = validate ? Array.from({ length: Math.ceil(ids.length / 50) }, (_, index) => ids.slice(index * 50, index * 50 + 50)) : [ids];
  const responses = await Promise.all(batches.map(batch => api.get('/v1/product/by-ids', { params: { ids: batch.join(',') } })));
  const raw = responses.flatMap(({ data }) => Array.isArray(data?.data) ? data.data : []);
  const products = raw.map((product: any) => normalizeProduct({
    ...product,
    id: product.product_id ?? product.id,
    campaign_item_id: product.id,
    title: product.product_name,
    brand: product.brand_name,
    price: product.price ?? product.final_price,
    originalPrice: product.original_price ?? product.mrp,
    image: product.image,
  }));
  if (!validate) return products;
  const allowed = new Set(ids);
  const seen = new Set<string>();
  return products.flatMap((product: any) => {
    const id = Number(product.id);
    const key = String(id);
    if (!Number.isSafeInteger(id) || id <= 0 || !allowed.has(key) || seen.has(key) || !isProductAvailable(product)) return [];
    seen.add(key);
    return [{ ...product, id }];
  });
};
