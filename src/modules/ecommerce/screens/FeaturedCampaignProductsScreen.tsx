import React, { useMemo } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, Text, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import { useInfiniteQuery } from '@tanstack/react-query';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import type { HomeStackParamList } from '../navigation/types';
import { fetchFeaturedCampaignProducts } from '../api/FeaturedCampaignApi';
import ProductHeadColor from '../constants/heading/Poduct_Head_Color';
import ProductCard from '../constants/product_cart/ProductCard';
import HomeSectionSkeleton from '../components/home/HomeSectionSkeleton';
import { TAB_BAR_HEIGHT } from '../../../bottombar/BottomTabs';
import { useAppTheme } from '../../../theme/ThemeContext';

export default function FeaturedCampaignProductsScreen() {
  const { campaignId, title } = useRoute<RouteProp<HomeStackParamList, 'FeaturedCampaignProducts'>>().params;
  const navigation = useNavigation<NativeStackNavigationProp<HomeStackParamList>>();
  const { theme } = useAppTheme();
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const query = useInfiniteQuery({
    queryKey: ['ecommerce', 'featured-campaign-products', campaignId],
    queryFn: ({ pageParam }) => fetchFeaturedCampaignProducts(campaignId, pageParam),
    initialPageParam: 1,
    getNextPageParam: page => page.nextPage,
    staleTime: 5 * 60 * 1000,
  });
  const products = useMemo(() => {
    const seen = new Set<string>();
    return (query.data?.pages ?? []).flatMap(page => page.products).filter(item => {
      const key = String(item.id);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [query.data]);
  const cardWidth = (width - 44) / 2;
  return <View style={[styles.screen, { backgroundColor: theme.background }]}>
    <ProductHeadColor title={title} onBackPress={() => navigation.goBack()} />
    {query.isLoading ? <HomeSectionSkeleton height={500} backgroundColor={theme.background} /> : query.isError && !products.length ?
      <View style={styles.message}><Text style={{ color: theme.secondaryText }}>{t('products:campaignProductsScreen.unableToLoadThisCampaign')}</Text><TouchableOpacity accessibilityRole="button" onPress={() => void query.refetch()}><Text style={{ color: theme.text }}>{t('common:retry')}</Text></TouchableOpacity></View> :
      <FlatList data={products} numColumns={2} keyExtractor={item => String(item.id)} columnWrapperStyle={styles.row}
        contentContainerStyle={[styles.list, { paddingBottom: TAB_BAR_HEIGHT + insets.bottom + 16 }]}
        refreshControl={<RefreshControl refreshing={query.isRefetching && !query.isFetchingNextPage} onRefresh={() => void query.refetch()} />}
        onEndReached={() => { if (query.hasNextPage && !query.isFetching && !query.isFetchNextPageError) void query.fetchNextPage(); }} onEndReachedThreshold={0.5}
        renderItem={({ item }) => <ProductCard item={item} cardWidth={cardWidth} onProductPress={(productId, product) => navigation.navigate('ProductDescription', { productId, variantId: product.variant_id ?? product.variantId, campaignId })} />}
        ListEmptyComponent={<View style={styles.message}><Text style={{ color: theme.secondaryText }}>{t('products:campaignProductsScreen.noProductsFoundInThis')}</Text></View>}
        ListFooterComponent={query.isFetchingNextPage ? <ActivityIndicator /> : query.isFetchNextPageError ? <TouchableOpacity onPress={() => void query.fetchNextPage()}><Text style={{ color: theme.text }}>{t('common:retry')}</Text></TouchableOpacity> : null}
      />}
  </View>;
}
const styles = StyleSheet.create({ screen: { flex: 1 }, list: { flexGrow: 1, paddingHorizontal: 16, paddingTop: 12 }, row: { justifyContent: 'space-between', marginBottom: 12 }, message: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12 } });
