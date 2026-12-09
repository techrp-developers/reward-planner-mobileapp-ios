import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AppState,
  FlatList,
  InteractionManager,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  ViewToken,
} from 'react-native';
import { useFocusEffect, useIsFocused } from '@react-navigation/native';
import { useQueryClient } from '@tanstack/react-query';

import Banner from '../constant/Banner';
import ServicesHome from '../home/ServicesHome';
import BannerSliderManual from '../home/BannerSliderManual';
import MostBookedServices from '../home/MostBookedServices';
import QuickServices from '../home/QuickServices';
import BundleService from '../home/BundleService';
import ExclusiveOffers from '../home/ExclusiveOffers';
import ServiceCampaigns from '../home/ServiceCampaigns';
import PromotionalBanner from '../../../ecommerce/components/home/PromotionalBanner';
import OffersBanner from '../../../ecommerce/components/home/OffersBanner';
import { useServicesTheme } from '../../utils/useServicesTheme';
import { useNavbarScroll } from '../../../../navbar/NavbarScrollContext';
import { useModuleContent } from '../../../common/cms/useModuleContent';
import ModuleSkeleton from '../../../common/components/ModuleSkeleton';
import DynamicServiceHome from '../home/DynamicServiceHome';
import { HOME_COLORS, HOME_SECTION_GAP } from '../home/HomeSectionHeader';
import { TAB_BAR_HEIGHT } from '../../../../bottombar/BottomTabs';
import { useBottomTabsInset } from '../../../../bottombar/BottomTabsInsetContext';
import { SERVICE_HOME_QUERY_KEY, useServiceHomeLayout } from '../../hooks/useServiceHome';

type ServiceSectionKey =
  | 'offersBanner'
  | 'campaigns'
  | 'banner'
  | 'services'
  | 'slider'
  | 'mostBooked'
  | 'quickServices'
  | 'exclusiveOffers'
  | 'bundles';

// Keep offers near the top; the promotional banner is the list header.
// Figma order: main banner, Explore, offers, Quick Picks, Most Booked, then the rest.
const SERVICE_SECTIONS: Array<{ key: ServiceSectionKey }> = [
  { key: 'slider' },
  { key: 'services' },
  { key: 'offersBanner' },
  { key: 'campaigns' },
  { key: 'banner' },

  // Figma order: Quick Picks before Most Booked.
  { key: 'quickServices' },
  { key: 'mostBooked' },
  { key: 'exclusiveOffers' },
  { key: 'bundles' },
];

const INITIAL_SERVICE_SECTIONS = new Set<ServiceSectionKey>([
  'banner',
  'services',
  'slider',
  'quickServices',
  'offersBanner',
]);
const READY_SERVICE_SECTIONS = new Set<ServiceSectionKey>(INITIAL_SERVICE_SECTIONS);

const ServiceSection = React.memo(({
  sectionKey,
  isReady,
}: {
  sectionKey: ServiceSectionKey;
  isReady: boolean;
}) => {
  if (!isReady) return <View style={styles.sectionPlaceholder} />;

  switch (sectionKey) {
    case 'offersBanner': return <View style={styles.cmsGap}><OffersBanner module="service" /></View>;
    case 'campaigns': return <ServiceCampaigns />;
    case 'banner': return <Banner />;
    case 'services': return <ServicesHome />;
    case 'slider': return <BannerSliderManual />;
    case 'mostBooked': return <MostBookedServices />;
    case 'quickServices': return <QuickServices />;
    case 'exclusiveOffers': return <ExclusiveOffers />;
    case 'bundles': return <BundleService />;
    default: return null;
  }
});

ServiceSection.displayName = 'ServiceHomeSection';

const ServicePromotionalBanner = React.memo(() => (
  <>
    <PromotionalBanner module="service" />
    <PromotionalBanner module="service" zone="brand_promotional_banner" />
  </>
));
ServicePromotionalBanner.displayName = 'ServicePromotionalBanner';

/** Figma: one white canvas; colour lives inside tiles, cards and illustrations. */
const useHomeCanvas = () => {
  const { colors, isDark } = useServicesTheme();
  return isDark ? colors.surface : HOME_COLORS.canvas;
};

/** The original hard-coded screen, used whenever no valid layout is available. */
function LegacyServiceHome() {
  const canvas = useHomeCanvas();
  // Last bundle price and CTA scroll fully clear of the floating tab bar and its RP button.
  const tabsInset = useBottomTabsInset();
  const listContent = useMemo(() => ({ paddingBottom: Math.max(tabsInset, TAB_BAR_HEIGHT) + 24 }), [tabsInset]);
  const { onScroll } = useNavbarScroll();
  const { refetch: refetchModuleContent } = useModuleContent('service');
  useFocusEffect(useCallback(() => {
    void refetchModuleContent();
  }, [refetchModuleContent]));
  const [readySections, setReadySections] = useState<Set<ServiceSectionKey>>(
    () => new Set(READY_SERVICE_SECTIONS),
  );
  const pendingReadySections = useRef<Set<ServiceSectionKey>>(new Set(READY_SERVICE_SECTIONS));

  const onViewableItemsChanged = useRef(
    ({ viewableItems }: { viewableItems: Array<ViewToken> }) => {
      const nextKeys = viewableItems
        .map((entry) => (entry.item as { key: ServiceSectionKey } | undefined)?.key)
        .filter((key): key is ServiceSectionKey => Boolean(key));

      const keysToAdd = nextKeys.filter((key) => !pendingReadySections.current.has(key));
      if (keysToAdd.length === 0) return;

      keysToAdd.forEach((key) => {
        pendingReadySections.current.add(key);
        READY_SERVICE_SECTIONS.add(key);
      });

      InteractionManager.runAfterInteractions(() => {
        setReadySections((previous) => {
          const next = new Set(previous);
          keysToAdd.forEach((key) => next.add(key));
          return next;
        });
      });
    },
  ).current;

  const viewabilityConfig = useRef({
    itemVisiblePercentThreshold: 8,
    minimumViewTime: 80,
  }).current;

  const renderItem = useCallback(
    ({ item }: { item: { key: ServiceSectionKey } }) => (
      <ServiceSection sectionKey={item.key} isReady={readySections.has(item.key)} />
    ),
    [readySections],
  );

  return (
    <View style={[styles.root, { backgroundColor: canvas }]}>
      <FlatList
        data={SERVICE_SECTIONS}
        renderItem={renderItem}
        keyExtractor={(item) => item.key}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={listContent}
        ListHeaderComponent={ServicePromotionalBanner}
        initialNumToRender={3}
        maxToRenderPerBatch={2}
        updateCellsBatchingPeriod={32}
        windowSize={5}
        removeClippedSubviews={false}
        onScroll={onScroll}
        scrollEventThrottle={16}
        onViewableItemsChanged={onViewableItemsChanged}
        viewabilityConfig={viewabilityConfig}
      />
    </View>
  );
}

/**
 * Refetches the home payload when it is stale and the screen regains focus or
 * the app returns to the foreground. Only this screen triggers refetches;
 * sections read the shared cache, so each refresh is a single request.
 */
function useServiceHomeAutoRefresh() {
  const queryClient = useQueryClient();
  const isFocused = useIsFocused();
  const refreshIfStale = useCallback(() => {
    // Never cancel-and-restart a request that is already in flight.
    if (queryClient.isFetching({ queryKey: SERVICE_HOME_QUERY_KEY }) > 0) return;
    queryClient.refetchQueries({ queryKey: SERVICE_HOME_QUERY_KEY, stale: true, type: 'active' }).catch(() => undefined);
  }, [queryClient]);

  useFocusEffect(refreshIfStale);

  useEffect(() => {
    if (!isFocused) return;
    let previous = AppState.currentState;
    const subscription = AppState.addEventListener('change', (next) => {
      if (previous.match(/inactive|background/) && next === 'active') refreshIfStale();
      previous = next;
    });
    return () => subscription.remove();
  }, [isFocused, refreshIfStale]);
}

function HomeSkeleton() {
  const { colors } = useServicesTheme();
  return (
    <View testID="service-home-loading" style={[styles.root, styles.skeleton, { backgroundColor: colors.surface }]}>
      <ModuleSkeleton variant="categories" height={160} />
      <ModuleSkeleton variant="services" height={220} />
      <ModuleSkeleton variant="services" height={220} />
    </View>
  );
}

function HomeRetry({ onRetry }: { onRetry: () => void }) {
  const { colors } = useServicesTheme();
  return (
    <View testID="service-home-error" style={[styles.root, styles.retry, { backgroundColor: colors.surface }]}>
      <Text style={[styles.retryText, { color: colors.text }]}>
        We couldn't load services. Check your connection and try again.
      </Text>
      <TouchableOpacity
        style={[styles.retryButton, { backgroundColor: colors.primary }]}
        onPress={onRetry}
        accessibilityRole="button"
      >
        <Text style={styles.retryButtonText}>Retry</Text>
      </TouchableOpacity>
    </View>
  );
}

/**
 * Uses the published dynamic layout when the response carries a supported
 * one; otherwise keeps the legacy screen. Cached data stays on screen during
 * background refreshes and after a failed refresh.
 */
function HomeScreen() {
  const canvas = useHomeCanvas();
  const { onScroll } = useNavbarScroll();
  const { data, layout, isLoading, isError, refetch } = useServiceHomeLayout();
  const [pulling, setPulling] = useState(false);
  useServiceHomeAutoRefresh();

  const onRefresh = useCallback(() => {
    setPulling(true);
    refetch().finally(() => setPulling(false));
  }, [refetch]);

  if (layout) {
    return (
      <View style={[styles.root, { backgroundColor: canvas }]}>
        <DynamicServiceHome layout={layout} refreshing={pulling} onRefresh={onRefresh} onScroll={onScroll} />
      </View>
    );
  }
  if (!data && isLoading) return <HomeSkeleton />;
  if (!data && isError) return <HomeRetry onRetry={() => { refetch().catch(() => undefined); }} />;
  return <LegacyServiceHome />;
}

export default React.memo(HomeScreen);

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  cmsGap: {
    marginTop: HOME_SECTION_GAP,
  },
  sectionPlaceholder: {
    minHeight: 140,
  },
  skeleton: {
    paddingTop: 16,
    gap: 16,
  },
  retry: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  retryText: {
    fontSize: 15,
    textAlign: 'center',
    marginBottom: 16,
  },
  retryButton: {
    borderRadius: 12,
    paddingHorizontal: 24,
    paddingVertical: 12,
  },
  retryButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
});
