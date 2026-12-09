import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { defaultCampaignFilters, type CampaignFilters } from './campaignListing';

export function useCampaignListing<T>(items: T[], getMetrics: (item: T) => { price: number; rating: number; discount: number }) {
  const [filters, setFilters] = useState<CampaignFilters>(defaultCampaignFilters);
  const results = useMemo(() => {
    const copy = [...items];
    if (filters.sort === 'price_low') copy.sort((a, b) => getMetrics(a).price - getMetrics(b).price);
    if (filters.sort === 'price_high') copy.sort((a, b) => getMetrics(b).price - getMetrics(a).price);
    if (filters.sort === 'rating') copy.sort((a, b) => getMetrics(b).rating - getMetrics(a).rating);
    return copy;
  }, [items, filters, getMetrics]);
  return { results, filters, setFilters };
}

export default function CampaignListingControls({ count, label, filters, setFilters }: any) {
  const nextSort = filters?.sort === 'featured' ? 'price_low' : filters?.sort === 'price_low' ? 'price_high' : 'featured';
  return (
    <View style={styles.wrap}>
      <Text style={styles.count}>{count} {label}{count === 1 ? '' : 's'}</Text>
      <Pressable accessibilityRole="button" onPress={() => setFilters?.({ ...defaultCampaignFilters, sort: nextSort })}>
        <Text style={styles.action}>{nextSort === 'featured' ? 'Featured' : nextSort === 'price_low' ? 'Price: low' : 'Price: high'}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 8 },
  count: { color: '#6B7280', fontSize: 13 },
  action: { color: '#111827', fontSize: 13, fontWeight: '700' },
});
