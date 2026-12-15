import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Image,
  Keyboard,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useFocusEffect } from '@react-navigation/native';
import { useQuery } from '@tanstack/react-query';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';

import { HomeStackParamList } from '../../navigation/type';
import SkeletonBox from '../constant/SkeletonBox';
import ScreenHeader from '../constant/navbar/ScreenHeaderColor';
import ServiceSearchBar from '../common/ServiceSearchBar';
import {
  fetchSearchSuggestions,
  getSearchHistory,
  saveSearchHistory,
  clearSearchHistory,
  type SearchSuggestion,
} from '../../api/SearchAPI';
import { getAllServicesCatalog } from '../../api/ServiceAPI';
import { useServiceHomeLayout } from '../../hooks/useServiceHome';
import { useServicesTheme } from '../../utils/useServicesTheme';
import { SERVICE_RADIUS, SERVICE_SPACE } from '../../theme/serviceTheme';
import { useAuth } from '../../../common/auth/context/AuthContext';

type Props = NativeStackScreenProps<HomeStackParamList, 'ServiceSearch'>;

type PopularService = { id: number; title: string; variantId?: number };

const MIN_QUERY = 2;
const DEBOUNCE_MS = 300;
const MAX_HISTORY = 10;
const MAX_POPULAR = 8;
const SERVICE_RENDERERS = new Set(['quick_picks_grid', 'service_offer_cards', 'service_carousel']);
// Shared with "See All" so both screens read one cached catalogue.
const CATALOG_QUERY_KEY = ['services', 'catalog', 'all'];
// ScreenHeader owns the top inset.
const SAFE_EDGES = ['left', 'right'] as const;

function useDebouncedValue<T>(value: T, delay: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

export default function ServiceSearchScreen({ navigation }: Props) {
  const { colors, isDark } = useServicesTheme();
  const { bottom } = useSafeAreaInsets();
  const { isAuthenticated } = useAuth();

  const [search, setSearch] = useState('');
  const [history, setHistory] = useState<string[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const navigatingRef = useRef(false);
  const pulse = useRef(new Animated.Value(0)).current;

  const typed = search.trim();
  const term = useDebouncedValue(typed, DEBOUNCE_MS);
  const queryKey = term.toLowerCase();
  const isSearchActive = typed.length >= MIN_QUERY;
  const debouncePending = typed !== term;

  // ── results: one request per distinct term; repeats come from the cache,
  //    and a superseded request is cancelled through its AbortSignal ──────────
  const results = useQuery({
    queryKey: ['service-search', queryKey],
    queryFn: ({ signal }) => fetchSearchSuggestions(term, signal),
    enabled: queryKey.length >= MIN_QUERY,
    staleTime: 60 * 1000,
    gcTime: 5 * 60 * 1000,
    retry: 1,
  });

  // ── popular: the services the published home already features ────────────
  const home = useServiceHomeLayout();
  const homePopular = useMemo<PopularService[]>(() => {
    const seen = new Set<number>();
    const picks: PopularService[] = [];
    const add = (id: unknown, title: unknown, variantId?: unknown) => {
      const serviceId = Number(id);
      if (!(serviceId > 0) || typeof title !== 'string' || !title.trim() || seen.has(serviceId)) return;
      seen.add(serviceId);
      picks.push({ id: serviceId, title: title.trim(), variantId: Number(variantId) > 0 ? Number(variantId) : undefined });
    };
    if (home.layout) {
      for (const section of home.layout.sections) {
        if (!SERVICE_RENDERERS.has(section.renderer) || !('items' in section)) continue;
        for (const item of section.items as any[]) add(item?.service_id, item?.title, item?.variant_id);
      }
    } else if (Array.isArray(home.data?.data)) {
      for (const section of home.data.data) {
        if (section?.section_type !== 'services') continue;
        for (const item of (section.items ?? []) as any[]) add(item?.service_id, item?.title ?? item?.name);
      }
    }
    return picks.slice(0, MAX_POPULAR);
  }, [home.layout, home.data]);

  // ── catalogue: category labels for results, and popular when home has none ─
  const needCatalog = isSearchActive || (!home.isLoading && homePopular.length === 0);
  const catalog = useQuery({
    queryKey: CATALOG_QUERY_KEY,
    queryFn: getAllServicesCatalog,
    staleTime: 5 * 60 * 1000,
    retry: 1,
    enabled: needCatalog,
  });
  const categoryById = useMemo(() => {
    const map = new Map<number, string>();
    for (const row of catalog.data ?? []) {
      const id = Number(row?.id);
      if (id > 0 && row?.category_name) map.set(id, String(row.category_name));
    }
    return map;
  }, [catalog.data]);
  const popular = useMemo<PopularService[]>(() => {
    if (homePopular.length) return homePopular;
    return (catalog.data ?? [])
      .filter(row => Number(row?.id) > 0 && row?.name)
      .slice(0, MAX_POPULAR)
      .map(row => ({ id: Number(row.id), title: String(row.name) }));
  }, [homePopular, catalog.data]);

  // ── skeleton pulse, only while a skeleton is on screen ────────────────────
  const showResultSkeleton = isSearchActive && (debouncePending || results.isPending) && !results.data;
  const animating = showResultSkeleton || historyLoading;
  useEffect(() => {
    if (!animating) return undefined;
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0, duration: 700, useNativeDriver: true }),
      ]),
    );
    anim.start();
    return () => anim.stop();
  }, [animating, pulse]);

  // ── history: an account feature, so guests never call it (it answers 401) ──
  useEffect(() => {
    if (!isAuthenticated) {
      setHistory([]);
      return undefined;
    }
    let active = true;
    setHistoryLoading(true);
    getSearchHistory().then(data => {
      if (!active) return;
      setHistory(Array.isArray(data) ? data : []);
      setHistoryLoading(false);
    });
    return () => {
      active = false;
    };
  }, [isAuthenticated]);

  // One navigation per tap burst; released when the screen is focused again.
  useFocusEffect(useCallback(() => {
    navigatingRef.current = false;
  }, []));

  const remember = useCallback((keyword: string) => {
    const value = keyword.trim();
    if (!value || !isAuthenticated) return;
    setHistory(prev => [value, ...prev.filter(h => h.toLowerCase() !== value.toLowerCase())].slice(0, MAX_HISTORY));
    saveSearchHistory(value); // fire-and-forget: never delays opening the service
  }, [isAuthenticated]);

  const openService = useCallback((service: PopularService) => {
    if (navigatingRef.current) return;
    navigatingRef.current = true;
    Keyboard.dismiss();
    remember(service.title);
    const params = {
      serviceId: service.id,
      title: service.title,
      ...(service.variantId ? { variantId: service.variantId } : {}),
    };
    // Search is also registered on the root stack, which has no ServiceDescription:
    // there, open it inside the Services module instead of an unhandled NAVIGATE.
    const routeNames: string[] = navigation.getState?.()?.routeNames ?? [];
    if (routeNames.length && !routeNames.includes('ServiceDescription')) {
      (navigation as any).navigate('Home', {
        screen: 'ServicesModule',
        params: { screen: 'ServiceDescription', params },
      });
      return;
    }
    navigation.navigate('ServiceDescription', params);
  }, [navigation, remember]);

  const handleResultPress = useCallback(
    (item: SearchSuggestion) => openService({ id: Number(item.id), title: item.title }),
    [openService],
  );

  const handleSubmit = useCallback(() => {
    Keyboard.dismiss();
    if (typed.length >= MIN_QUERY && results.data?.length) remember(typed);
  }, [typed, results.data, remember]);

  const handleClearHistory = useCallback(() => {
    setHistory([]);
    clearSearchHistory();
  }, []);

  const resultList = results.data ?? [];
  const showError = isSearchActive && !debouncePending && results.isError && !results.data;
  const showEmpty = isSearchActive && !debouncePending && results.isSuccess && resultList.length === 0;
  const chipStyle = { backgroundColor: colors.surface, borderColor: colors.divider };

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.background }]} edges={SAFE_EDGES}>
      <ScreenHeader title="Search Services">
        <View style={styles.searchWrap}>
          <ServiceSearchBar
            value={search}
            onChangeText={setSearch}
            placeholder="Search PAN card, ITR filing, passport…"
            onSubmitEditing={handleSubmit}
            autoFocus
          />
        </View>
      </ScreenHeader>

      <ScrollView
        style={styles.flex}
        contentContainerStyle={[styles.content, { paddingBottom: bottom + 24 }]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        automaticallyAdjustKeyboardInsets
        showsVerticalScrollIndicator={false}
      >
        {!isSearchActive ? (
          <>
            {historyLoading ? (
              <View style={styles.section}>
                <View style={styles.chips}>
                  {[96, 72, 110, 84].map((w, i) => (
                    <SkeletonBox key={i} pulse={pulse} width={w} height={32} borderRadius={SERVICE_RADIUS.pill} />
                  ))}
                </View>
              </View>
            ) : history.length > 0 ? (
              <View style={styles.section}>
                <View style={styles.sectionHead}>
                  <Text style={[styles.sectionTitle, { color: colors.textStrong }]}>Recent Searches</Text>
                  <TouchableOpacity
                    onPress={handleClearHistory}
                    hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                    accessibilityRole="button"
                    accessibilityLabel="Clear all recent searches"
                  >
                    <Text style={[styles.link, { color: colors.primary }]}>Clear All</Text>
                  </TouchableOpacity>
                </View>
                <View style={styles.chips}>
                  {history.map(keyword => (
                    <TouchableOpacity
                      key={keyword}
                      style={[styles.chip, chipStyle]}
                      activeOpacity={0.7}
                      onPress={() => setSearch(keyword)}
                      accessibilityRole="button"
                      accessibilityLabel={`Search ${keyword}`}
                    >
                      <MaterialCommunityIcons name="history" size={14} color={colors.muted} />
                      <Text style={[styles.chipText, { color: colors.text }]} numberOfLines={1}>{keyword}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            ) : null}

            {popular.length > 0 ? (
              <View style={styles.section}>
                <Text style={[styles.sectionTitle, styles.sectionTitleGap, { color: colors.textStrong }]}>Popular Searches</Text>
                <View style={styles.chips}>
                  {popular.map(service => (
                    <TouchableOpacity
                      key={service.id}
                      style={[styles.chip, chipStyle]}
                      activeOpacity={0.7}
                      onPress={() => openService(service)}
                      accessibilityRole="button"
                      accessibilityLabel={`Open ${service.title}`}
                    >
                      <MaterialCommunityIcons name="trending-up" size={14} color={colors.primary} />
                      <Text style={[styles.chipText, { color: colors.text }]} numberOfLines={1}>{service.title}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            ) : home.isLoading || (needCatalog && catalog.isLoading) ? (
              <View style={styles.centerSmall}>
                <ActivityIndicator color={colors.primary} />
              </View>
            ) : null}

            {!historyLoading && history.length === 0 && popular.length === 0 && !home.isLoading && !catalog.isLoading ? (
              <StateMessage
                icon="magnify"
                title="Find a service"
                body={`Type at least ${MIN_QUERY} characters to search services.`}
                colors={colors}
              />
            ) : null}
          </>
        ) : showResultSkeleton ? (
          <View style={styles.list}>
            {[0, 1, 2, 3].map(i => (
              <View key={i} style={styles.row}>
                <SkeletonBox pulse={pulse} width={48} height={48} borderRadius={SERVICE_RADIUS.small} />
                <View style={styles.rowText}>
                  <SkeletonBox pulse={pulse} width="70%" height={13} borderRadius={SERVICE_RADIUS.pill} />
                  <SkeletonBox pulse={pulse} width="40%" height={10} borderRadius={SERVICE_RADIUS.pill} style={styles.skeletonGap} />
                </View>
              </View>
            ))}
          </View>
        ) : showError ? (
          <StateMessage
            icon="wifi-off"
            title="Couldn't load results"
            body="Check your connection and try again."
            actionLabel="Try Again"
            onAction={() => results.refetch()}
            busy={results.isFetching}
            colors={colors}
          />
        ) : showEmpty ? (
          <StateMessage
            icon="file-search-outline"
            title={`No services found for "${typed}"`}
            body="Check the spelling or try a different keyword."
            colors={colors}
          />
        ) : (
          <View style={[styles.list, styles.card, { backgroundColor: colors.surface, borderColor: colors.divider }]}>
            {resultList.map((item, index) => (
              <ResultRow
                key={`${item.type ?? 'service'}-${item.id}`}
                item={item}
                category={categoryById.get(Number(item.id))}
                last={index === resultList.length - 1}
                onPress={handleResultPress}
                colors={colors}
                isDark={isDark}
              />
            ))}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

type Colors = ReturnType<typeof useServicesTheme>['colors'];

const ResultRow = React.memo(function ResultRowView({
  item, category, last, onPress, colors, isDark,
}: {
  item: SearchSuggestion;
  category?: string;
  last: boolean;
  onPress: (item: SearchSuggestion) => void;
  colors: Colors;
  isDark: boolean;
}) {
  const [imageFailed, setImageFailed] = useState(false);
  const uri = typeof item.image === 'string' && item.image.trim() ? item.image : null;
  return (
    <TouchableOpacity
      activeOpacity={0.7}
      style={[styles.row, styles.rowPad, !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.divider }]}
      onPress={() => onPress(item)}
      accessibilityRole="button"
      accessibilityLabel={`${item.title}${category ? `, ${category}` : ''}`}
    >
      <View style={[styles.thumb, { backgroundColor: isDark ? colors.surfaceAlt : colors.primarySoft }]}>
        {uri && !imageFailed ? (
          <Image source={{ uri }} style={styles.thumbImg} resizeMode="cover" onError={() => setImageFailed(true)} />
        ) : (
          <MaterialCommunityIcons name="briefcase-outline" size={22} color={colors.primary} />
        )}
      </View>
      <View style={styles.rowText}>
        <Text style={[styles.rowTitle, { color: colors.text }]} numberOfLines={2}>{item.title}</Text>
        <Text style={[styles.rowMeta, { color: colors.muted }]} numberOfLines={1}>{category || 'Service'}</Text>
      </View>
      <MaterialCommunityIcons name="chevron-right" size={22} color={colors.subtle} />
    </TouchableOpacity>
  );
});

function StateMessage({
  icon, title, body, actionLabel, onAction, busy, colors,
}: {
  icon: string;
  title: string;
  body: string;
  actionLabel?: string;
  onAction?: () => void;
  busy?: boolean;
  colors: Colors;
}) {
  return (
    <View style={styles.state}>
      <View style={[styles.stateIcon, { backgroundColor: colors.primarySoft }]}>
        <MaterialCommunityIcons name={icon} size={26} color={colors.primary} />
      </View>
      <Text style={[styles.stateTitle, { color: colors.textStrong }]}>{title}</Text>
      <Text style={[styles.stateBody, { color: colors.muted }]}>{body}</Text>
      {actionLabel && onAction ? (
        <TouchableOpacity
          style={[styles.stateBtn, { backgroundColor: colors.primary }]}
          onPress={onAction}
          disabled={busy}
          activeOpacity={0.8}
          accessibilityRole="button"
        >
          {busy ? <ActivityIndicator color="#FFFFFF" size="small" /> : <Text style={styles.stateBtnText}>{actionLabel}</Text>}
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  searchWrap: {
    paddingHorizontal: SERVICE_SPACE.page,
    paddingTop: 4,
    paddingBottom: 8,
  },
  content: {
    paddingHorizontal: SERVICE_SPACE.page,
    paddingTop: 16,
  },

  // ── idle sections ─────────────────────────────────────────────────────────
  section: { marginBottom: 24 },
  sectionHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  sectionTitle: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '700',
  },
  sectionTitleGap: { marginBottom: 8 },
  link: {
    fontSize: 13,
    fontWeight: '600',
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 32,
    paddingHorizontal: 12,
    borderRadius: SERVICE_RADIUS.pill,
    borderWidth: 1,
    maxWidth: '100%',
  },
  chipText: {
    fontSize: 13,
    fontWeight: '500',
    flexShrink: 1,
  },
  centerSmall: { paddingVertical: 24, alignItems: 'center' },

  // ── results ───────────────────────────────────────────────────────────────
  list: { gap: 0 },
  card: {
    borderRadius: SERVICE_RADIUS.card,
    borderWidth: 1,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 64,
    paddingVertical: 8,
  },
  rowPad: { paddingHorizontal: 12 },
  thumb: {
    width: 48,
    height: 48,
    borderRadius: SERVICE_RADIUS.small,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  thumbImg: { width: '100%', height: '100%' },
  rowText: {
    flex: 1,
    minWidth: 0,
    marginHorizontal: 12,
  },
  rowTitle: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '600',
  },
  rowMeta: {
    fontSize: 12,
    lineHeight: 16,
    marginTop: 2,
  },
  skeletonGap: { marginTop: 8 },

  // ── loading / empty / error ───────────────────────────────────────────────
  state: {
    alignItems: 'center',
    paddingTop: 40,
    paddingHorizontal: 24,
  },
  stateIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  stateTitle: {
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '700',
    textAlign: 'center',
  },
  stateBody: {
    fontSize: 13,
    lineHeight: 18,
    marginTop: 4,
    textAlign: 'center',
  },
  stateBtn: {
    marginTop: 16,
    minHeight: 44,
    minWidth: 128,
    paddingHorizontal: 24,
    borderRadius: SERVICE_RADIUS.button,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stateBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
});
