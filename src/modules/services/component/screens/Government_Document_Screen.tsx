import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  FlatList,
  View,
  StyleSheet,
  Text,
  ListRenderItem,
} from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import CategoryCard from '../constant/CategoryCard';
import NeedHelpBanner from '../government/NeedHelpBanner';
import SkeletonBox from '../constant/SkeletonBox';

import { HomeStackParamList } from '../../navigation/type';
import { getServiceImageUrl } from '../../utils/serviceImage';
import { useCategoryServices } from '../../hooks/useCategoryServices';
import { isMutualFundCategory } from '../../hooks/useServiceHomeNavigation';
import { useLegacyShowEnquiry } from '../../hooks/useLegacyShowEnquiry';
import { withLegacyShowEnquiry } from '../../utils/customerPricing';
import { getCachedService, prefetchServiceDetails } from '../../utils/serviceCache';
import type { CategoryServiceItem } from '../../services/categoryServices';
import ScreenHeader from '../constant/navbar/ScreenHeaderColor';
import HeaderCartButton from '../common/HeaderCartButton';
import ServiceSearchBar from '../common/ServiceSearchBar';
import CachedImage from '../../../common/components/CachedImage';
import { useServicesTheme } from '../../utils/useServicesTheme';
import { formatInr } from '../../utils/formatInr';
import { normalizeText } from '../../utils/serviceDetailsContent';
import { TAB_BAR_HEIGHT } from '../../../../bottombar/BottomTabs';
import {
  SERVICE_SPACE,
  ServiceThemeProvider,
  useCategoryTheme,
  type CategoryDescriptor,
} from '../../theme/serviceTheme';

/** The contextual search appears once a category has enough services to need it. */
const SEARCH_MIN_SERVICES = 4;

const formatDays = (days: unknown) => {
  const n = Number(days);
  if (!Number.isFinite(n) || n <= 0) return undefined;
  return n === 1 ? '1 Day' : `${n} Days`;
};

type RouteProps = RouteProp<
  HomeStackParamList,
  'Government_Document_Screen'
>;

function GovernmentDocumentSkeleton() {
  const servicesTheme = useServicesTheme();
  const theme = useCategoryTheme();
  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 750,
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0,
          duration: 750,
          useNativeDriver: true,
        }),
      ]),
    );
    anim.start();
    return () => anim.stop();
  }, [pulse]);

  // Same footprint as the real cards, so nothing jumps when they arrive.
  return (
    <View>
      {[1, 2, 3, 4].map(index => (
        <View
          key={'gov-skeleton-' + index}
          style={[
            styles.skeletonCard,
            {
              backgroundColor: servicesTheme.colors.surface,
              borderColor: servicesTheme.isDark ? servicesTheme.colors.border : theme.border,
            },
          ]}
        >
          <SkeletonBox pulse={pulse} width={72} height={72} borderRadius={12} style={styles.skeletonImage} />
          <View style={styles.skeletonContent}>
            <SkeletonBox pulse={pulse} width="70%" height={15} />
            <SkeletonBox pulse={pulse} width="92%" height={12} style={styles.skeletonLine} />
            <SkeletonBox pulse={pulse} width="45%" height={14} style={styles.skeletonLine} />
          </View>
        </View>
      ))}
    </View>
  );
}

/** Category identity on the header gradient: icon, description and service count. */
function CategoryIntro({ icon, description, count }: { icon: string | null; description: string | null; count: number | null }) {
  const { colors, isDark } = useServicesTheme();
  const theme = useCategoryTheme();
  if (!icon && !description && count == null) return null;
  return (
    <View style={styles.intro}>
      {icon ? (
        <View style={[styles.introIcon, { backgroundColor: isDark ? theme.iconBg : 'rgba(255,255,255,0.8)' }]}>
          <CachedImage uri={icon} style={styles.introArt} resizeMode="contain" />
        </View>
      ) : null}
      <View style={styles.introCopy}>
        {description ? (
          <Text style={[styles.introText, { color: colors.muted }]} numberOfLines={2}>{description}</Text>
        ) : null}
        {count != null ? (
          <View style={[styles.countChip, { backgroundColor: theme.badgeBg }]}>
            <Text style={[styles.countText, { color: theme.badgeText }]}>
              {count} service{count === 1 ? '' : 's'}
            </Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}

export default function Government_Document_Screen() {
  const route = useRoute<RouteProps>();
  const categoryId = Number(route?.params?.categoryId || 0);
  const navigation = useNavigation<NativeStackNavigationProp<HomeStackParamList>>();
  const state = useCategoryServices(categoryId);
  const name = state.category?.name || route?.params?.title || state.directTitle || null;
  const descriptor = useMemo<CategoryDescriptor>(
    () => ({ name, slug: state.category?.slug ?? null, color: state.category?.color ?? null }),
    [name, state.category?.color, state.category?.slug],
  );

  // A banner or link that targets the Mutual Fund category lands on the informative
  // MF module (as the Explore tile does), never on a plain service listing.
  const mutualFund = isMutualFundCategory(state.category?.name || '');
  useEffect(() => {
    if (mutualFund) navigation.replace('MutualFundCalculators');
  }, [mutualFund, navigation]);

  return (
    <ServiceThemeProvider category={descriptor}>
      <CategoryScreenBody categoryId={categoryId} title={name || 'Services'} state={state} />
    </ServiceThemeProvider>
  );
}

function CategoryScreenBody({
  categoryId,
  title,
  state,
}: {
  categoryId: number;
  title: string;
  state: ReturnType<typeof useCategoryServices>;
}) {
  const navigation = useNavigation<NativeStackNavigationProp<HomeStackParamList>>();
  const servicesTheme = useServicesTheme();
  const theme = useCategoryTheme();
  const pageBackground = servicesTheme.isDark ? servicesTheme.colors.background : theme.backgroundAlt;
  const hasNavigatedRef = useRef(false);
  const [query, setQuery] = useState('');

  const { services: listed, loading, error, directServiceId, directTitle, category } = state;
  // Category lists don't send the dashboard's Show Enquiry toggle; the catalogue does.
  const isLegacyEnquiry = useLegacyShowEnquiry();
  const services = useMemo(
    () => listed.map(item => {
      const pricing = withLegacyShowEnquiry(item.pricing, isLegacyEnquiry(item.serviceId));
      return pricing === item.pricing ? item : { ...item, pricing };
    }),
    [listed, isLegacyEnquiry],
  );

  useEffect(() => {
    if (!directServiceId || directServiceId <= 0) return;
    if (hasNavigatedRef.current) return;

    hasNavigatedRef.current = true;

    const cached = getCachedService(directServiceId) ?? undefined;
    __DEV__ && console.log(
      '[Government_Document_Screen] navigating to ServiceDescription for service',
      directServiceId,
      '| seededFromCache:',
      !!cached,
    );

    navigation.navigate('ServiceDescription', {
      serviceId: directServiceId,
      categoryId,
      title: directTitle,
      serviceData: cached,
    });

    prefetchServiceDetails(directServiceId).catch(() => undefined);
  }, [categoryId, directServiceId, directTitle, navigation]);

  const filtered = useMemo(() => {
    const needle = normalizeText(query);
    if (!needle) return services;
    return services.filter(item => normalizeText(`${item.name} ${item.description}`).includes(needle));
  }, [query, services]);

  const keyExtractor = useCallback((item: CategoryServiceItem, index: number) => {
    const id = Number(item?.id || 0);
    return String(id > 0 ? id : index);
  }, []);

  const renderServiceCard = useCallback<ListRenderItem<CategoryServiceItem>>(({ item }) => {
    return (
      <View style={styles.categoryItem}>
        <CategoryCard
          serviceId={item.id}
          title={item.name}
          description={item.description}
          image={getServiceImageUrl(item.service_image, 'small')}
          pricing={item.pricing}
          enquiryOnly={item.enquiryOnly}
          fromPrice={item.isStartingPrice}
          variantId={item.startingVariantId}
          priceText={formatInr(String(item.price ?? '')) ?? undefined}
          days={formatDays(item.estimated_days)}
          rating={item.rating}
          reviewCount={item.review_count}
        />
      </View>
    );
  }, []);

  const header = (
    <ScreenHeader
      title={title}
      onBackPress={() => navigation.goBack()}
      rightAction={<HeaderCartButton onPress={() => navigation.navigate('CartScreen')} />}
      compact
    >
      <View style={styles.headerExtras}>
        <CategoryIntro
          icon={category?.icon ?? null}
          description={category?.description ?? null}
          count={!loading && !error && !directServiceId ? services.length : null}
        />
        {services.length >= SEARCH_MIN_SERVICES ? (
          <ServiceSearchBar
            value={query}
            onChangeText={setQuery}
            placeholder={`Search in ${title}`}
            style={styles.search}
          />
        ) : null}
      </View>
    </ScreenHeader>
  );

  if (!Number.isFinite(categoryId) || categoryId <= 0) {
    return (
      <View style={[styles.root, { backgroundColor: pageBackground }]}>
        <View style={styles.centeredState}>
          <Text style={[styles.stateText, { color: servicesTheme.colors.muted }]}>Unable to open this category.</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.root, { backgroundColor: pageBackground }]}>
      {header}

      {loading ? (
        <View style={styles.scrollContent}>
          <View style={styles.categoryContainer}>
            <GovernmentDocumentSkeleton />
          </View>
        </View>
      ) : error ? (
        <View style={styles.centeredState}>
          <Text style={[styles.stateText, { color: servicesTheme.colors.muted }]}>{error}</Text>
        </View>
      ) : (
        <FlatList
          key={categoryId}
          data={filtered}
          renderItem={renderServiceCard}
          keyExtractor={keyExtractor}
          initialNumToRender={6}
          windowSize={7}
          removeClippedSubviews={true}
          maxToRenderPerBatch={8}
          updateCellsBatchingPeriod={50}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
          ListFooterComponent={<NeedHelpBanner categoryId={categoryId} categoryName={title} />}
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <Text style={[styles.stateText, { color: servicesTheme.colors.muted }]}>
                {query ? `No services match "${query.trim()}".` : 'No services found in this category.'}
              </Text>
            </View>
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  headerExtras: {
    paddingHorizontal: SERVICE_SPACE.page,
    paddingBottom: 8,
    gap: 8,
  },
  intro: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  introIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  introArt: { width: 34, height: 34 },
  introCopy: {
    flex: 1,
    gap: 4,
    alignItems: 'flex-start',
  },
  introText: {
    fontSize: 12.5,
    lineHeight: 17,
  },
  countChip: {
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  countText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  search: {},
  scrollContent: {
    paddingTop: 10,
    // Clear the floating bottom tab bar so the help card is fully visible.
    paddingBottom: TAB_BAR_HEIGHT + 16,
  },
  categoryContainer: {
    paddingHorizontal: SERVICE_SPACE.page,
  },
  categoryItem: {
    paddingHorizontal: SERVICE_SPACE.page,
  },
  centeredState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  emptyState: {
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingVertical: 32,
  },
  stateText: {
    fontSize: 14,
    textAlign: 'center',
  },
  skeletonCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 16,
    padding: 9,
    marginBottom: SERVICE_SPACE.card,
    borderWidth: 1,
    overflow: 'hidden',
  },
  skeletonImage: {
    flexShrink: 0,
  },
  skeletonContent: {
    flex: 1,
    marginLeft: 10,
  },
  skeletonLine: {
    marginTop: 8,
  },
});
