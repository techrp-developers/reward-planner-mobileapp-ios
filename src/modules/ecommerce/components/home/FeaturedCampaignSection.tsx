import React, { useCallback, useEffect, useState } from 'react';
import { AppState, Platform, ImageBackground, StyleSheet, Text, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useQuery } from '@tanstack/react-query';
import type { HomeStackParamList } from '../../navigation/types';
import { fetchActiveFeaturedCampaign } from '../../api/FeaturedCampaignApi';
import ProductCard from '../../constants/product_cart/ProductCard';
import HorizontalProductList from '../common/HorizontalProductList';
import HomeSectionSkeleton from './HomeSectionSkeleton';
import { useAppTheme } from '../../../../theme/ThemeContext';
import { useTranslation } from 'react-i18next';

const KEY = ['ecommerce', 'home', 'featured-campaign'] as const;

export default function FeaturedCampaignSection() {
  const navigation = useNavigation<NativeStackNavigationProp<HomeStackParamList>>();
  const { theme } = useAppTheme();
  const navigationLocked = React.useRef(false);
  useFocusEffect(useCallback(() => { navigationLocked.current = false; }, []));
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const [imageFailed, setImageFailed] = useState(false);
  const query = useQuery({ queryKey: KEY, queryFn: fetchActiveFeaturedCampaign, staleTime: 5 * 60 * 1000, gcTime: 30 * 60 * 1000 });
  const { dataUpdatedAt, refetch } = query;
  useEffect(() => {
    const listener = AppState.addEventListener('change', state => {
      if (state === 'active' && Date.now() - dataUpdatedAt >= 5 * 60 * 1000) refetch();
    });
    return () => listener.remove();
  }, [dataUpdatedAt, refetch]);
  useEffect(() => {
    if (__DEV__ && query.isError) {
      const status = (query.error as any)?.response?.status;
      console.warn('[Featured campaign] Unable to load campaign', status === 404 ? '(route not found; check backend deployment)' : '');
    }
  }, [query.isError, query.error]);
  const campaign = query.data?.campaign;
  const background = campaign?.background;
  const image = background?.image_url ?? background?.image ?? background?.url;
  useEffect(() => setImageFailed(false), [image]);
  const cardWidth = Math.round(width * (width >= 768 ? 0.22 : 0.42));
  const onProductPress = useCallback((productId: number | string, item: any) => {
    if (campaign) navigation.navigate('ProductDescription', { productId, variantId: item.variant_id ?? item.variantId, campaignId: campaign.campaign_id });
  }, [campaign, navigation]);
  if (query.isLoading) return <HomeSectionSkeleton height={620} backgroundColor={theme.background} />;
  if (query.isError && (!query.data?.campaign || Platform.OS !== 'ios')) return null;
  const products = query.data?.products ?? [];
  if (!campaign || (Platform.OS !== 'ios' && !products.length)) return null;
  const content = <View style={styles.content}>
    <View style={styles.header}>
      <Text style={styles.heading}>{campaign.title}</Text>
      <TouchableOpacity accessibilityRole="button" style={styles.button} disabled={Platform.OS === 'ios' && (!products.length || query.isFetching || query.isError)} onPress={() => { if (Platform.OS === 'ios' && (navigationLocked.current || !products.length || query.isFetching || query.isError)) return; navigationLocked.current = true; navigation.navigate('FeaturedCampaignProducts', { campaignId: campaign.campaign_id, title: campaign.title }); }}>
        <Text style={styles.buttonText}>{campaign.cta_text || t('products:featuresProduct.exploreMore')}</Text>
      </TouchableOpacity>
    </View>
    {[products.slice(0, 5), products.slice(5, 10)].map((row, rowIndex) => row.length ? <HorizontalProductList
      key={rowIndex} data={row} itemWidth={cardWidth} gap={12} estimatedItemSize={cardWidth + 12}
      contentContainerStyle={styles.row} keyExtractor={(item: any) => String(item.id)}
      renderCard={({ item, shouldLoadImage }) => <ProductCard item={item} cardWidth={cardWidth} shouldLoadImage={shouldLoadImage} onProductPress={onProductPress} />}
    /> : null)}
  </View>;
  const baseColor = background?.color || theme.card;
  const backgroundType = background?.type?.toLowerCase();
  if ((!backgroundType || backgroundType === 'image') && image && !imageFailed && /^https:\/\//i.test(image)) return <ImageBackground source={{ uri: image }} resizeMode="cover" onError={() => setImageFailed(true)} style={{ backgroundColor: baseColor }}><View style={styles.overlay}>{content}</View></ImageBackground>;
  if ((!backgroundType || backgroundType === 'gradient') && Array.isArray(background?.colors) && background.colors.length >= 2) return <LinearGradient colors={background.colors} style={{ backgroundColor: baseColor }}>{content}</LinearGradient>;
  return <View style={{ backgroundColor: baseColor }}>{content}</View>;
}
const styles = StyleSheet.create({
  content: { paddingTop: 20, paddingBottom: 8 }, overlay: { backgroundColor: 'rgba(0,0,0,0.45)' },
  header: { paddingHorizontal: 16, marginBottom: 16, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10, backgroundColor: 'rgba(0,0,0,0.45)', paddingVertical: 8 },
  heading: { color: '#fff', fontSize: 18, fontWeight: '700', flexShrink: 1 },
  button: { borderRadius: 14, backgroundColor: 'rgba(0,0,0,0.45)', paddingHorizontal: 12, paddingVertical: 8 },
  buttonText: { color: '#fff', fontSize: 13, fontWeight: '600' }, row: { paddingHorizontal: 16 },
});
