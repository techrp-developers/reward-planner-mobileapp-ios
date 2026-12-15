import React, { useMemo } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';

import { useServiceHome } from '../../hooks/useServiceHome';
import type { ServiceItem } from '../../navigation/type';
import { useServicesTheme } from '../../utils/useServicesTheme';
import ServiceCardPressable from '../common/ServiceCardPressable';
import { getServicePriceDisplay } from '../../utils/servicePriceDisplay';
import CachedImage from '../../../common/components/CachedImage';
import { useServiceHomeNavigation } from '../../hooks/useServiceHomeNavigation';
import type { SectionOf } from '../../types/ServiceHomeTypes';
import { legacyServiceToCardItem, type HomeCardItem } from '../../utils/legacyHomeItems';
import HomeSectionHeader, { HOME_COLORS, HOME_SECTION_GAP } from './HomeSectionHeader';
import { useEnquiryLabels } from '../../hooks/useEnquiryLabels';

const HORIZONTAL_PADDING = 16;
const GRID_COLUMNS = 3;
const GRID_GAP = 10;
/** Legacy home shows two rows; See All shows the rest. */
const LEGACY_HOME_QUICK_LIMIT = GRID_COLUMNS * 2;

const fallbackImg = require('../../assete/gov_documet/domacile_certificate.png');

/** Figma circular pastel backgrounds, cycled when no colour is configured. */
const QUICK_PALETTE = ['#FDE6DC', '#FDE1EA', '#DCEAFB', '#ECE3FB', '#DCE5F6', '#FCEFD9'];
const QUICK_PALETTE_DARK = ['#3D2E28', '#3A2A31', '#26323F', '#30283F', '#252E3B', '#3A3326'];

type QuickProps = { section: SectionOf<'quick_picks_grid'> };

/** Compact shortcuts sized to the section's configured column count. */
export function QuickPicksGrid({ items, columns = GRID_COLUMNS }: { items: HomeCardItem[]; columns?: number }) {
  const { width } = useWindowDimensions();
  const servicesTheme = useServicesTheme();
  const openDestination = useServiceHomeNavigation();
  const enquiryLabels = useEnquiryLabels();
  const cellWidth = Math.floor((width - HORIZONTAL_PADDING * 2 - GRID_GAP * (columns - 1)) / columns);
  // Figma: compact circles with a ~32 dp illustration.
  const circle = Math.round(Math.min(Math.max(cellWidth * 0.42, 44), 52));
  const palette = servicesTheme.isDark ? QUICK_PALETTE_DARK : QUICK_PALETTE;
  // The backend picks the items; a repeated key would only be an accidental duplicate.
  const unique = useMemo(() => {
    const seen = new Set<string>();
    return items.filter(item => (seen.has(item.key) ? false : (seen.add(item.key), true)));
  }, [items]);

  return (
    <View style={dynamicStyles.grid}>
      {unique.map((item, index) => {
        const display = item.pricing ? getServicePriceDisplay(item.pricing) : null;
        const price = display?.kind === 'price' ? display : null;

        return (
          <ServiceCardPressable
            key={item.key}
            onPress={() => openDestination(item.navigation, item.title, { displayed: item })}
            style={[dynamicStyles.cell, { width: cellWidth }]}
            accessibilityLabel={price ? `${item.title}, ${price.payable}` : display?.kind === 'enquiry' ? `${item.title}, ${enquiryLabels.quoteOnRequest}` : item.title}
          >
            <View
              style={[
                dynamicStyles.circle,
                {

                  width: circle,
                  height: circle,
                  borderRadius: circle / 2,
                  backgroundColor: (!servicesTheme.isDark && item.background_color) || palette[index % palette.length],
                },
              ]}
            >
              <CachedImage
                uri={item.image_url}
                fallbackSource={fallbackImg}
                style={{ width: Math.round(circle * 0.62), height: Math.round(circle * 0.62) }}
                resizeMode="contain"
              />
            </View>
            <Text style={[dynamicStyles.label, { color: servicesTheme.isDark ? servicesTheme.colors.text : HOME_COLORS.text }]} numberOfLines={2}>
              {item.title}
            </Text>
            {/* A shortcut, not a product card: one compact price line at most (full pricing is on Details). */}
            {price || display?.kind === 'enquiry' ? (
              <Text style={[dynamicStyles.price, { color: servicesTheme.isDark ? servicesTheme.colors.muted : HOME_COLORS.muted }]} numberOfLines={1}>
                {price ? price.payable : enquiryLabels.quoteOnRequest}
              </Text>
            ) : null}

          </ServiceCardPressable>
        );
      })}
    </View>
  );
}

function DynamicQuickServices({ section }: QuickProps) {
  const openDestination = useServiceHomeNavigation();
  return (
    <View style={dynamicStyles.section}>
      <HomeSectionHeader
        title={section.title}
        subtitle={section.subtitle}
        seeAll={section.see_all}
        onSeeAll={(destination, title) => openDestination(destination, title)}
      />
      <QuickPicksGrid items={section.items} columns={section.columns ?? GRID_COLUMNS} />
    </View>
  );
}

export default function QuickServices({ section }: Partial<QuickProps> = {}) {
  return section ? <DynamicQuickServices section={section} /> : <LegacyQuickServices />;
}

const dynamicStyles = StyleSheet.create({
  section: { marginTop: HOME_SECTION_GAP },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: HORIZONTAL_PADDING,
    columnGap: GRID_GAP,
    rowGap: 16,
  },
  cell: { alignItems: 'center', borderRadius: 14, paddingHorizontal: 2 },
  // Flat pastel circle: no ring, no shadow.
  circle: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  // Always two lines tall (titles wrap at most twice), so every price in a row sits on one line.
  label: { marginTop: 8, fontSize: 12, lineHeight: 16, minHeight: 32, fontWeight: '500', textAlign: 'center' },
  price: { marginTop: 2, fontSize: 15, fontWeight: '600', fontVariant: ['tabular-nums'] },
});

/** No published layout: the legacy rows drawn as the same circular shortcuts. */
function LegacyQuickServices() {
  const navigation = useNavigation<any>();
  const servicesTheme = useServicesTheme();
  const { data: homeData, isLoading, error } = useServiceHome();

  const quickServicesSection = useMemo(() => {
    if (!homeData?.data || !Array.isArray(homeData.data)) return null;
    return homeData.data.find(section => section.section_key === 'quick_services') ?? null;
  }, [homeData]);
  const items = useMemo(
    () => ((quickServicesSection?.items as ServiceItem[] | undefined) ?? []).map(legacyServiceToCardItem),
    [quickServicesSection],
  );
  const title = quickServicesSection?.title || 'Quick Picks';

  if (isLoading) {
    return (
      <View style={styles.container}>
        <HomeSectionHeader title={title} />
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="small" color={servicesTheme.colors.primary} />
        </View>
      </View>
    );
  }

  if (error || items.length === 0) return null;

  return (
    <View style={styles.container}>
      <HomeSectionHeader
        title={title}
        seeAll={{ enabled: true, total_items: items.length, destination: { type: 'section', section_key: 'quick_services' } }}
        // No section endpoint without a layout: See All lists every quick service from the home payload.
        onSeeAll={() => navigation.navigate('ServiceHomeSection', { legacySectionKey: 'quick_services', title })}
      />
      <QuickPicksGrid items={items.slice(0, LEGACY_HOME_QUICK_LIMIT)} columns={GRID_COLUMNS} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { marginTop: HOME_SECTION_GAP },
  loadingContainer: { paddingVertical: 24, justifyContent: 'center', alignItems: 'center' },
});
