import { queryClient } from '../../../../query/queryClient';
import ModuleSkeleton from '../../../common/components/ModuleSkeleton';
import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  useWindowDimensions,
} from 'react-native';
import CachedImage from '../../../common/components/CachedImage';
import { useServiceHomeNavigation } from '../../hooks/useServiceHomeNavigation';
import type { HomeCategoryItem, HomeDestination, SectionOf } from '../../types/ServiceHomeTypes';
import HomeSectionHeader, { HOME_COLORS, HOME_PAGE_MARGIN, HOME_SECTION_GAP } from './HomeSectionHeader';
import { homeTilePastel } from '../../theme/homePastels';
import ServiceCardPressable from '../common/ServiceCardPressable';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useQuery } from '@tanstack/react-query';
import type { HomeStackParamList } from '../../navigation/type';

import { getServiceByCategory } from '../../api/ServiceAPI';
import { prefetchService } from '../../utils/serviceCache';
import { getServiceImageUrl } from '../../utils/serviceImage';
import { useServicesTheme } from '../../utils/useServicesTheme';
import {
  categoryDescriptorFrom,
  fetchServiceCategories,
  SERVICE_CATEGORIES_QUERY_KEY,
  SERVICE_CATEGORIES_STALE_TIME,
  useThemeFor,
  type CategoryDescriptor,
} from '../../theme/serviceTheme';

type ExploreProps = { section: SectionOf<'category_grid'> };

/**
 * Figma Explore tile: a compact pastel rectangle holding the category's
 * illustration, with the name underneath on the white page (never inside the
 * colour). Tiles in a row share the same height whatever the name length.
 */
export function CategoryTile({ title, subtitle, image, category, tileColor, width, onPress }: {
  title: string;
  subtitle?: string | null;
  image: string | null;
  /** Which category theme the fallback tint comes from. */
  category: CategoryDescriptor;
  /** Manager-configured tile colour (light mode only); always wins. */
  tileColor?: string | null;
  width: number;
  onPress: () => void;
}) {
  const { colors, isDark } = useServicesTheme();
  const theme = useThemeFor(category);
  const tileHeight = Math.round(Math.min(Math.max(width * 0.68, 70), 80));
  const art = Math.round(Math.min(Math.max(tileHeight * 0.64, 44), 52));
  const fill = isDark ? theme.iconBg : homeTilePastel(theme, tileColor);
  return (
    <ServiceCardPressable
      onPress={onPress}
      accessibilityLabel={subtitle ? `${title}, ${subtitle}` : title}
      style={[dynamicStyles.tileWrap, { width }]}
    >
      <View style={[dynamicStyles.tile, { height: tileHeight, backgroundColor: fill }]}>
        <CachedImage uri={image} style={{ width: art, height: art }} resizeMode="contain" />
      </View>
      <Text style={[dynamicStyles.label, { color: isDark ? colors.text : HOME_COLORS.text }]} numberOfLines={2}>{title}</Text>
      {subtitle ? <Text style={[dynamicStyles.sublabel, { color: isDark ? colors.muted : HOME_COLORS.muted }]} numberOfLines={1}>{subtitle}</Text> : null}
    </ServiceCardPressable>
  );
}

function DynamicExploreServices({ section }: ExploreProps) {
  const { width } = useWindowDimensions();
  const openDestination = useServiceHomeNavigation();
  const columns = section.columns ?? 3;
  const tileWidth = Math.floor((width - HOME_PAGE_MARGIN * 2 - EXPLORE_GAP * (columns - 1)) / columns);

  const onPress = (item: HomeCategoryItem) => openDestination(item.navigation, item.title);
  const onSeeAll = (destination: HomeDestination, title: string) => openDestination(destination, title);
  // The same category record the category page themes itself from, so the tile matches it.
  const { data: categories } = useQuery({
    queryKey: SERVICE_CATEGORIES_QUERY_KEY,
    queryFn: fetchServiceCategories,
    staleTime: SERVICE_CATEGORIES_STALE_TIME,
    gcTime: 30 * 60 * 1000,
  });
  const descriptorFor = (item: HomeCategoryItem): CategoryDescriptor => {
    const match = item.category_id ? (categories ?? []).find((c: any) => Number(c?.id) === item.category_id) : null;
    return match ? categoryDescriptorFrom(match) : { name: item.title };
  };

  return (
    <View style={dynamicStyles.section}>
      <HomeSectionHeader title={section.title} subtitle={section.subtitle} seeAll={section.see_all} onSeeAll={onSeeAll} />
      <View style={dynamicStyles.grid}>
        {section.items.map((item) => (
          <CategoryTile
            key={item.key}
            title={item.title}
            subtitle={item.subtitle}
            image={item.icon_url}
            category={descriptorFor(item)}
            tileColor={item.background_color}
            width={tileWidth}
            onPress={() => onPress(item)}
          />
        ))}
      </View>
    </View>
  );
}

export default function ServicesHome({ section }: Partial<ExploreProps> = {}) {
  return section ? <DynamicExploreServices section={section} /> : <LegacyServicesHome />;
}

/** Figma: 12 dp between tiles, 16 dp between rows. */
const EXPLORE_GAP = 12;

const dynamicStyles = StyleSheet.create({
  section: { marginTop: HOME_SECTION_GAP },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-start',
    paddingHorizontal: HOME_PAGE_MARGIN,
    columnGap: EXPLORE_GAP,
    rowGap: 16,
  },
  tileWrap: { alignItems: 'center', borderRadius: 14 },
  tile: { width: '100%', borderRadius: 15, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  label: { marginTop: 7, fontSize: 13.5, lineHeight: 18, fontWeight: '600', textAlign: 'center' },
  sublabel: { fontSize: 11.5, lineHeight: 15, textAlign: 'center', marginTop: 1 },
  legacyTitle: { paddingHorizontal: HOME_PAGE_MARGIN, marginBottom: 12, fontSize: 17.5, lineHeight: 23, fontWeight: '700', letterSpacing: -0.2 },
});

export const prefetchServiceCategories = () => queryClient.prefetchQuery({
  queryKey: SERVICE_CATEGORIES_QUERY_KEY,
  queryFn: fetchServiceCategories,
  staleTime: SERVICE_CATEGORIES_STALE_TIME,
});

function LegacyServicesHome() {
  const navigation = useNavigation<NativeStackNavigationProp<HomeStackParamList>>();
  const { width } = useWindowDimensions();
  const { colors } = useServicesTheme();
  const tileWidth = Math.floor((width - HOME_PAGE_MARGIN * 2 - EXPLORE_GAP * 2) / 3);
  const { data: categories = [], isLoading: loading } = useQuery({
    queryKey: SERVICE_CATEGORIES_QUERY_KEY,
    queryFn: fetchServiceCategories,
    staleTime: SERVICE_CATEGORIES_STALE_TIME,
    gcTime: 30 * 60 * 1000,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
  });

  const handleCategoryPress = async (category: any) => {
    const categoryId = Number(category?.id);
    if (!Number.isFinite(categoryId) || categoryId <= 0) {
      return;
    }

    // Mutual Fund category → open calculator grid directly
    const categoryName = String(category?.name || '').toLowerCase();
    if (
      categoryName.includes('mutual fund') ||
      categoryName.includes('mf calculator') ||
      categoryName.includes('mutual fund calculator')
    ) {
      navigation.navigate('MutualFundCalculators');
      return;
    }

    const displayType = String(category?.display_type || 'list').toLowerCase();
    const title = String(category?.name || 'Service');

    const navigateToDirect = (serviceId: number) => {
      // Warm ServiceDescription data before/while transition happens.
      prefetchService(serviceId);
      try {
        navigation.navigate('ServiceDescription', {
          serviceId,
          categoryId,
          title,
        });
      } catch {
        const parentNav = (navigation as any).getParent?.();
        parentNav?.navigate?.('ServiceStack', {
          screen: 'ServiceDescription',
          params: { serviceId, categoryId, title },
        });
      }
    };

    // Prefer local ServiceHomeStack route; fallback to parent AppStack route.
    try {
      if (displayType === 'direct') {
        const directRes = await getServiceByCategory(categoryId);
        const serviceId = Number((directRes as any)?.service?.id || 0);
        if (Number.isFinite(serviceId) && serviceId > 0) {
          navigateToDirect(serviceId);
          return;
        }

        // Last resort for malformed direct response
        navigation.navigate('Government_Document_Screen', { categoryId, title });
        return;
      }

      navigation.navigate('Government_Document_Screen', { categoryId, title });
      return;
    } catch {
      const parentNav = (navigation as any).getParent?.();
      parentNav?.navigate?.('ServiceStack', {
        screen: 'Government_Document_Screen',
        params: { categoryId },
      });
    }
  };

  return (
    <View style={dynamicStyles.section}>
      {loading ? (
        <ModuleSkeleton variant="services" height={104} />
      ) : categories.length ? (
        <>
          <Text style={[dynamicStyles.legacyTitle, { color: colors.text }]} accessibilityRole="header">Explore Categories</Text>
          <View style={dynamicStyles.grid}>
            {categories.map((item) => (
              <CategoryTile
                key={item.id}
                title={item.name}
                image={getServiceImageUrl(item.icon, 'small')}
                category={categoryDescriptorFrom(item)}
                width={tileWidth}
                onPress={() => { void handleCategoryPress(item); }}
              />
            ))}
          </View>
        </>
      ) : null}
    </View>
  );
}

