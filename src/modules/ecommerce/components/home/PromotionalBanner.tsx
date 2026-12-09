import React from 'react';
import { Linking, Platform, type StyleProp, type ViewStyle } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { HomeStackParamList } from '../../navigation/types';
import { fetchResolvedZones } from '../../../common/cms/cmsContentApi';
import type { CmsModuleKey, CmsOffersBannerEntry } from '../../../common/cms/cmsContentApi';
import { useModuleContent, moduleContentQueryKey } from '../../../common/cms/useModuleContent';
import { queryClient } from '../../../../query/queryClient';
import CmsBannerGallery from './CmsBannerGallery';
import useCmsBannerNavigation from './useCmsBannerNavigation';

// Full-width banner attached under the navbar; slides every few seconds when
// the CMS entry has several images.
export const PROMOTIONAL_SLIDE_MS = 4000;

type Props = {
  module?: CmsModuleKey;
  inset?: number;
  style?: StyleProp<ViewStyle>;
  zone?: 'promotional_banner' | 'brand_promotional_banner';
  content?: CmsOffersBannerEntry | null;
};

function PromotionalBanner({ module = 'product', inset, style, zone = 'promotional_banner', content }: Props) {
  const navigation = useNavigation<NativeStackNavigationProp<HomeStackParamList>>();
  const { moduleContent, dataUpdatedAt } = useModuleContent(module);
  const banner = (content ?? (zone === 'brand_promotional_banner'
    ? moduleContent?.brand_promotional_banner
    : moduleContent?.promotional_banner)) as CmsOffersBannerEntry | null | undefined;
  const productNavigation = useCmsBannerNavigation(banner, module, dataUpdatedAt);
  const contentId = module === 'product' ? Number(banner?.content_id) : 0;
  const press = React.useCallback(() => {
    if (contentId > 0) navigation.navigate('CampaignProducts', { contentId, title: banner?.title || 'Offers' });
    else if (banner?.redirect_link) Linking.openURL(banner.redirect_link).catch(() => undefined);
  }, [contentId, banner?.title, banner?.redirect_link, navigation]);
  return <CmsBannerGallery banner={banner} fallbackRatio={2048 / 1008} inset={inset} style={style}
    slider autoplayMs={PROMOTIONAL_SLIDE_MS}
    onPress={Platform.OS === 'ios' && module === 'product' ? productNavigation.onPress : contentId > 0 || banner?.redirect_link ? press : undefined}
    canPress={Platform.OS === 'ios' && module === 'product' ? productNavigation.canPress : undefined} />;
}
export default React.memo(PromotionalBanner);
export const prefetchPromotionalBanner = (module: CmsModuleKey = 'product') => queryClient.prefetchQuery({
  queryKey: moduleContentQueryKey(module), queryFn: () => fetchResolvedZones(module), staleTime: 5 * 60 * 1000,
});
