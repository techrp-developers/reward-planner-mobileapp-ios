import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useQuery } from '@tanstack/react-query';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';

import CachedImage from '../../../common/components/CachedImage';
import { getAllServicesCatalog, getServiceHomeSection } from '../../api/ServiceAPI';
import { useServiceHome } from '../../hooks/useServiceHome';
import { useServiceHomeNavigation } from '../../hooks/useServiceHomeNavigation';
import type { HomeStackParamList, ServiceItem } from '../../navigation/type';
import { legacyServiceToCardItem } from '../../utils/legacyHomeItems';
import type { HomeSection } from '../../types/ServiceHomeTypes';
import { prefetchServiceDetails } from '../../utils/serviceCache';
import { parseHomeSection } from '../../utils/serviceHomeLayout';
import { useServicesTheme } from '../../utils/useServicesTheme';
import ScreenHeader from '../constant/navbar/ScreenHeaderColor';
import { TAB_BAR_HEIGHT } from '../../../../bottombar/BottomTabs';
import { HomeSectionView } from '../home/DynamicServiceHome';
import { HOME_PAGE_MARGIN } from '../home/HomeSectionHeader';
import { ServiceOfferCardList } from '../home/MostBookedServices';
import { QuickPicksGrid } from '../home/QuickServices';

type Props = NativeStackScreenProps<HomeStackParamList, 'ServiceHomeSection'>;

export const serviceHomeSectionQueryKey = (sectionKey: string) => ['service-home', 'section', sectionKey] as const;

/** The full collection of one section, drawn with the same components as the home screen. */
function SectionBody({ section }: { section: HomeSection }) {
  switch (section.renderer) {
    case 'quick_picks_grid':
      return <QuickPicksGrid items={section.items} columns={section.columns ?? 3} />;
    case 'service_offer_cards':
    case 'service_carousel':
      return <ServiceOfferCardList items={section.items} />;
    default:
      // Banners, categories, bundles and CMS: reuse the home renderer without its header.
      return <HomeSectionView section={{ ...section, title: '', see_all: { enabled: false } }} />;
  }
}

function StateMessage({ text, onRetry }: { text: string; onRetry?: () => void }) {
  const { colors } = useServicesTheme();
  return (
    <View style={styles.state}>
      <Text style={[styles.stateText, { color: colors.muted }]}>{text}</Text>
      {onRetry ? (
        <TouchableOpacity
          onPress={onRetry}
          style={[styles.retry, { backgroundColor: colors.primary }]}
          accessibilityRole="button"
        >
          <Text style={styles.retryText}>Retry</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

type SeeAllState = {
  title: string;
  isLoading: boolean;
  isError: boolean;
  refetch: () => Promise<unknown>;
  body: React.ReactNode;
};

/** Shared chrome: back header, title, pull-to-refresh, loading / error / empty states. */
function SeeAllFrame({ state, onBack }: { state: SeeAllState; onBack: () => void }) {
  const { colors } = useServicesTheme();
  const [pulling, setPulling] = useState(false);
  const { refetch } = state;
  const onRefresh = useCallback(() => {
    setPulling(true);
    refetch().finally(() => setPulling(false));
  }, [refetch]);

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.surface }]} edges={['left', 'right', 'bottom']}>
      <ScreenHeader title={state.title || 'Services'} onBackPress={onBack} compact />
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={pulling} onRefresh={onRefresh} tintColor={colors.primary} />}
      >
        <View style={styles.topGap} />
        {state.isLoading ? (
          <ActivityIndicator testID="see-all-loading" style={styles.loading} color={colors.primary} />
        ) : state.isError ? (
          <StateMessage text="Couldn't load these services." onRetry={() => { refetch().catch(() => undefined); }} />
        ) : state.body ?? <StateMessage text="Nothing to show here right now." />}
      </ScrollView>
    </SafeAreaView>
  );
}

/** See All: every eligible item of one published section. */
function SectionSeeAll({ sectionKey, title, onBack }: { sectionKey: string; title?: string; onBack: () => void }) {
  const query = useQuery({
    queryKey: serviceHomeSectionQueryKey(sectionKey),
    queryFn: () => getServiceHomeSection(sectionKey),
    staleTime: 60 * 1000,
    retry: 1,
  });
  const section = useMemo(() => parseHomeSection(query.data?.data), [query.data]);
  const state: SeeAllState = {
    title: title || section?.title || '',
    isLoading: query.isLoading,
    // Keep showing the last good list if a refresh fails.
    isError: query.isError && !query.data,
    refetch: query.refetch,
    body: section ? <SectionBody section={section} /> : null,
  };
  return <SeeAllFrame state={state} onBack={onBack} />;
}

/** Upper bound on a manager-picked list, and on parallel detail requests. */
export const MAX_SELECTED_SERVICES = 30;
const SUMMARY_BATCH_SIZE = 4;

type ServiceSummaryRow = { serviceId: number; name: string; image: string | null };

/**
 * Loads the selected services in the manager's order, at most
 * SUMMARY_BATCH_SIZE requests at a time. Details already in the service cache
 * cost nothing. There's no batch endpoint yet (see the delivery report).
 */
export async function fetchServiceSummaries(serviceIds: number[]) {
  const results: Array<ServiceSummaryRow | null> = [];
  for (let i = 0; i < serviceIds.length; i += SUMMARY_BATCH_SIZE) {
    const batch = serviceIds.slice(i, i + SUMMARY_BATCH_SIZE);
    const details = await Promise.all(batch.map((id) => prefetchServiceDetails(id).catch(() => null)));
    details.forEach((detail, j) => {
      const name = detail?.service?.name;
      results.push(name ? { serviceId: batch[j], name, image: detail?.service?.service_image || null } : null);
    });
  }
  const rows = results.filter((row): row is ServiceSummaryRow => row !== null);
  return { rows, unavailable: serviceIds.length - rows.length };
}

/** A manager-picked list of services (`services` destination). Prices live on the details screen. */
function ServiceIdList({ serviceIds, title, onBack }: { serviceIds: number[]; title?: string; onBack: () => void }) {
  const { colors } = useServicesTheme();
  const openDestination = useServiceHomeNavigation();
  const ids = useMemo(() => serviceIds.slice(0, MAX_SELECTED_SERVICES), [serviceIds]);
  const query = useQuery({
    queryKey: ['services', 'selected-summaries', ids],
    queryFn: () => fetchServiceSummaries(ids),
    staleTime: 5 * 60 * 1000,
    enabled: ids.length > 0,
  });
  const rows = query.data?.rows ?? [];
  const unavailable = query.data?.unavailable ?? 0;

  const state: SeeAllState = {
    title: title || 'Services',
    isLoading: query.isLoading,
    // Every selected service failed or is gone: offer a retry.
    isError: (query.isError && !query.data) || (query.isSuccess && rows.length === 0 && ids.length > 0),
    refetch: query.refetch,
    body: rows.length ? (
      <View style={styles.rows}>
        {unavailable > 0 ? (
          <Text style={[styles.notice, { color: colors.muted }]}>
            {unavailable === 1 ? '1 service is no longer available.' : `${unavailable} services are no longer available.`}
          </Text>
        ) : null}
        {rows.map(({ serviceId, name, image }) => (
          <TouchableOpacity
            key={serviceId}
            style={[styles.row, { backgroundColor: colors.surfaceAlt }]}
            onPress={() => openDestination({ type: 'service', service_id: serviceId }, name)}
            accessibilityRole="button"
            accessibilityLabel={name}
          >
            <CachedImage uri={image} style={styles.rowImage} />
            <Text style={[styles.rowTitle, { color: colors.text }]} numberOfLines={2}>{name}</Text>
            <MaterialIcons name="chevron-right" size={22} color={colors.muted} />
          </TouchableOpacity>
        ))}
      </View>
    ) : null,
  };
  return <SeeAllFrame state={state} onBack={onBack} />;
}

/**
 * See All when no layout is published: the legacy home has no per-section
 * endpoint, so the full list comes from the (already cached) home payload.
 */
function LegacySectionSeeAll({ sectionKey, title, onBack }: { sectionKey: string; title?: string; onBack: () => void }) {
  const query = useServiceHome();
  // Quick Picks See All lists the whole catalogue: the home payload carries only the picked few.
  const withCatalog = sectionKey === 'quick_services';
  const catalog = useQuery({
    queryKey: ['services', 'catalog', 'all'],
    queryFn: getAllServicesCatalog,
    staleTime: 5 * 60 * 1000,
    retry: 1,
    enabled: withCatalog,
  });
  const section = useMemo(
    () => (Array.isArray(query.data?.data) ? query.data.data.find(s => s.section_key === sectionKey) ?? null : null),
    [query.data, sectionKey],
  );
  const items = useMemo(() => {
    const picked = ((section?.items as ServiceItem[] | undefined) ?? []).map(legacyServiceToCardItem);
    if (!withCatalog) return picked;
    // The section's own order first, then every other service once.
    const seen = new Set(picked.map(item => item.service_id));
    const rest = (catalog.data ?? [])
      .map(catalogRowToServiceItem)
      .filter((row): row is ServiceItem => row !== null && !seen.has(row.service_id) && (seen.add(row.service_id), true))
      .map(legacyServiceToCardItem);
    return [...picked, ...rest];
  }, [section, withCatalog, catalog.data]);
  const refetch = useCallback(
    () => Promise.all([query.refetch(), withCatalog ? catalog.refetch() : null]),
    [query, catalog, withCatalog],
  );
  const state: SeeAllState = {
    title: title || section?.title || '',
    isLoading: query.isLoading || (withCatalog && catalog.isLoading),
    // A failed catalogue still leaves the section's own items on screen.
    isError: query.isError && !query.data && !items.length,
    refetch,
    body: items.length ? (
      withCatalog
        ? <QuickPicksGrid items={items} columns={3} />
        : <ServiceOfferCardList items={items} />
    ) : null,
  };
  return <SeeAllFrame state={state} onBack={onBack} />;
}

/** `/service/all-services` row → the legacy home row shape (`id` is the service id). */
function catalogRowToServiceItem(row: any): ServiceItem | null {
  const serviceId = Number(row?.id ?? row?.service_id);
  if (!(serviceId > 0) || !row?.name) return null;
  return {
    service_id: serviceId,
    variant_id: null,
    name: row.name,
    title: row.name,
    description: row.description ?? undefined,
    service_image: row.service_image ?? null,
    customer_pricing: row.customer_pricing ?? null,
    enquiry: Boolean(row.enquiry_only),
  } as unknown as ServiceItem;
}

export default function ServiceHomeSectionScreen({ navigation, route }: Props) {
  const { sectionKey, serviceIds, legacySectionKey, title } = route.params;
  const onBack = useCallback(() => navigation.goBack(), [navigation]);
  if (sectionKey) {
    return <SectionSeeAll key={sectionKey} sectionKey={sectionKey} title={title} onBack={onBack} />;
  }
  if (legacySectionKey) {
    return <LegacySectionSeeAll key={legacySectionKey} sectionKey={legacySectionKey} title={title} onBack={onBack} />;
  }
  return <ServiceIdList serviceIds={serviceIds ?? []} title={title} onBack={onBack} />;
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { paddingBottom: TAB_BAR_HEIGHT + 24 },
  topGap: { height: 16 },
  loading: { marginTop: 48 },
  state: { alignItems: 'center', marginTop: 48, paddingHorizontal: 32 },
  stateText: { fontSize: 14, textAlign: 'center' },
  retry: { marginTop: 16, borderRadius: 12, paddingHorizontal: 24, paddingVertical: 10 },
  retryText: { color: '#FFFFFF', fontWeight: '700' },
  rows: { paddingHorizontal: HOME_PAGE_MARGIN, gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', borderRadius: 14, padding: 12, gap: 12 },
  rowImage: { width: 48, height: 48 },
  rowTitle: { flex: 1, fontSize: 15, fontWeight: '600' },
  notice: { fontSize: 13, marginBottom: 2 },
});
