import React from 'react';
import { Linking, Platform } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useQueries, useQueryClient } from '@tanstack/react-query';
import type { CmsDestination, CmsOfferImage, CmsOffersBannerEntry } from '../../../common/cms/cmsContentApi';
import type { HomeStackParamList } from '../../navigation/types';
import { collectionProductsQueryKey, getCollectionProducts } from '../../api/CollectionProductsApi';

const hasDestination = (value: CmsDestination) =>
  Boolean(value.redirect_link) || ['target_type', 'target_id', 'target_ids'].some(key => Object.prototype.hasOwnProperty.call(value, key));

export function normalizeBannerProductIds(destination: CmsDestination): string[] {
  if (String(destination.target_type ?? '').trim().toLowerCase() !== 'product') return [];
  let values: unknown = destination.target_ids;
  if (typeof values === 'string') {
    const raw = values;
    try { values = JSON.parse(raw); } catch { values = raw.split(','); }
  }
  const all = [...(Array.isArray(values) ? values : values == null ? [] : [values]), destination.target_id];
  return [...new Set(all.flatMap(value => {
    const text = typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '';
    if (!/^\d+$/.test(text)) return [];
    const id = Number(text);
    return Number.isSafeInteger(id) && id > 0 ? [String(id)] : [];
  }))];
}

export default function useCmsBannerNavigation(banner: CmsOffersBannerEntry | null | undefined, module: string, contentUpdatedAt = 0) {
  const navigation = useNavigation<NativeStackNavigationProp<HomeStackParamList>>();
  const locked = React.useRef(false);
  const queryClient = useQueryClient();
  useFocusEffect(React.useCallback(() => { locked.current = false; }, []));
  const destinations = React.useMemo(() => [banner, ...(banner?.images ?? [])].filter(Boolean) as CmsDestination[], [banner]);
  const idSets = React.useMemo(() => destinations.map(destination => normalizeBannerProductIds(destination)), [destinations]);
  const uniqueIdSets = React.useMemo(() => {
    const unique = new Map<string, string[]>();
    idSets.forEach(ids => { if (ids.length) unique.set(ids.join(','), ids); });
    return [...unique.values()];
  }, [idSets]);
  const queries = useQueries({ queries: uniqueIdSets.map(ids => ({
    queryKey: [...collectionProductsQueryKey(ids), 'cms-validation', contentUpdatedAt], queryFn: () => getCollectionProducts(ids),
    enabled: Platform.OS === 'ios' && module === 'product' && ids.length > 0,
    staleTime: 5 * 60 * 1000,
  })) });
  const resolve = (image?: CmsOfferImage) => {
    const original = image && banner?.images?.find(item => item.image_id === image.image_id);
    const destination = original && hasDestination(original) ? original : banner;
    const index = destinations.indexOf(destination as CmsDestination);
    const type = String(destination?.target_type ?? '').trim().toLowerCase();
    const product = type === 'product';
    const ids = index >= 0 ? idSets[index] : [];
    const queryIndex = uniqueIdSets.findIndex(item => item.join(',') === ids.join(','));
    const result = queries[queryIndex];
    const products = result && !result.isError && !result.isFetching ? result.data ?? [] : [];
    const redirect = original?.redirect_link || (!original || !hasDestination(original) ? banner?.redirect_link : null);
    return { product, products, redirect };
  };
  const canPress = (image?: CmsOfferImage) => {
    const result = resolve(image);
    return result.product ? result.products.length > 0 : Boolean(result.redirect);
  };
  const onPress = (image?: CmsOfferImage) => {
    const result = resolve(image);
    if (result.product && result.products.length && !locked.current) {
      locked.current = true;
      const ids = result.products.map((item: any) => String(item.id));
      queryClient.setQueryData(collectionProductsQueryKey(ids), result.products);
      navigation.navigate('CampaignProducts', { productIds: ids.join(','), title: banner?.title || 'Offers' });
    } else if (!result.product && result.redirect) {
      Linking.openURL(result.redirect).catch(() => undefined);
    }
  };
  return { canPress, onPress };
}
