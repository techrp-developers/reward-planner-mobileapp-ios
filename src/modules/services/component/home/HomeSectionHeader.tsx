import React, { memo } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import type { HomeDestination, SeeAll } from '../../types/ServiceHomeTypes';
import { useServicesTheme } from '../../utils/useServicesTheme';
import { SERVICE_SPACE, useCategoryTheme } from '../../theme/serviceTheme';

/** Shared sizes for the Service Home (compact tokens from the service theme). */
export const HOME_PAGE_MARGIN = SERVICE_SPACE.page;
/** Space between Home sections (Figma: 22-26 dp on a white canvas). */
export const HOME_SECTION_GAP = 24;
export const HOME_GRID_GAP = SERVICE_SPACE.card;

/** Service Home palette (Figma): white canvas, near-black headings, brand purple links. */
export const HOME_COLORS = {
  canvas: '#FFFFFF',
  text: '#171923',
  muted: '#667085',
  seeAll: '#8053D7',
  border: '#ECECF2',
  discount: '#E71946',
  success: '#16834C',
} as const;

/** Accent for See All and the Book Now buttons (the current category theme's button colour). */
export const useHomeAccent = () => useCategoryTheme().button;

type Props = {
  title: string;
  /** Manager-set line under the title (e.g. "Insurance, investments, documents…"). */
  subtitle?: string | null;
  seeAll?: SeeAll;
  onSeeAll?: (destination: HomeDestination, title: string) => void;
};

/** Title with an optional subtitle on the left; small purple "See All" text on the right when enabled. */
function HomeSectionHeader({ title, subtitle, seeAll, onSeeAll }: Props) {
  const { colors, isDark } = useServicesTheme();
  const destination = seeAll?.enabled ? seeAll.destination : null;
  if (!title && !destination) return null;

  return (
    <View style={styles.row}>
      <View style={styles.copy}>
        {title ? (
          <Text style={[styles.title, { color: isDark ? colors.text : HOME_COLORS.text }]} numberOfLines={2} accessibilityRole="header">
            {title}
          </Text>
        ) : null}
        {subtitle ? (
          <Text style={[styles.subtitle, { color: isDark ? colors.muted : HOME_COLORS.muted }]} numberOfLines={2}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {destination && onSeeAll ? (
        <TouchableOpacity
          activeOpacity={0.7}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          onPress={() => onSeeAll(destination, title)}
          accessibilityRole="button"
          accessibilityLabel={`See all ${title}`}
          style={styles.seeAllButton}
        >
          <Text style={[styles.seeAll, { color: isDark ? colors.primary : HOME_COLORS.seeAll }]}>See All</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

export default memo(HomeSectionHeader);

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: HOME_PAGE_MARGIN,
    marginBottom: 12,
    gap: 10,
  },
  copy: { flex: 1 },
  title: { fontSize: 17.5, lineHeight: 23, fontWeight: '700', letterSpacing: -0.2 },
  subtitle: { fontSize: 12.5, lineHeight: 17, marginTop: 2 },
  // Plain text link (no pill); the touch area comes from padding + hitSlop.
  seeAllButton: { minHeight: 32, justifyContent: 'center', paddingLeft: 8 },
  seeAll: { fontSize: 13, fontWeight: '600' },
});
