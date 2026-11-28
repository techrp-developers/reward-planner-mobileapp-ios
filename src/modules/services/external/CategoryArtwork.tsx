import React from 'react';
import { StyleSheet, View } from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import type { CatalogueItem } from './api';
import { lightPalette } from './tokens';

const ICONS: Record<string, string> = {
  'sports-shoe': 'shoe-sneaker',
  'leather-shoe': 'shoe-formal',
  bag: 'bag-personal-outline',
  jacket: 'tshirt-crew-outline',
  sofa: 'sofa-outline',
  helmet: 'racing-helmet',
  trolley: 'bag-suitcase-outline',
  toy: 'toy-brick-outline',
  accessory: 'watch-variant',
};

export function iconKeyFor(item: Pick<CatalogueItem, 'code' | 'iconKey'>): string {
  const serverKey = item.iconKey?.trim().toLowerCase();
  if (serverKey && ICONS[serverKey]) return serverKey;

  const code = item.code.toLowerCase();
  if (code.includes('sport') && code.includes('shoe')) return 'sports-shoe';
  if (code.includes('shoe')) return 'leather-shoe';
  if (code.includes('sofa')) return 'sofa';
  if (code.includes('helmet')) return 'helmet';
  if (code.includes('trolley')) return 'trolley';
  if (code.includes('toy')) return 'toy';
  if (code.includes('jacket')) return 'jacket';
  if (code.includes('accessor')) return 'accessory';
  if (code.includes('bag') || code.includes('backpack')) return 'bag';
  return '';
}

export function iconNameFor(item: Pick<CatalogueItem, 'code' | 'iconKey'>): string {
  const key = iconKeyFor(item);
  return key ? ICONS[key] : 'shimmer';
}

export default function CategoryArtwork({
  item,
  size = 56,
  color,
  backgroundColor,
}: {
  item: Pick<CatalogueItem, 'code' | 'iconKey'>;
  size?: number;
  color?: string;
  backgroundColor?: string;
}) {
  const tileSize = Math.max(size, 44);
  const key = iconKeyFor(item);
  const tint = key === 'sports-shoe' ? lightPalette.shoes : key === 'leather-shoe' ? lightPalette.leather : lightPalette[key as keyof Pick<typeof lightPalette, 'bag' | 'jacket' | 'sofa' | 'helmet' | 'trolley' | 'toy' | 'accessory'>] || lightPalette.neutral;
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.tile, { width: tileSize, height: tileSize, backgroundColor: backgroundColor ?? tint.background, borderRadius: Math.round(tileSize * 0.3) }]}
    >
      <MaterialCommunityIcons name={iconNameFor(item)} size={Math.round(tileSize * 0.48)} color={color ?? tint.icon} />
    </View>
  );
}

const styles = StyleSheet.create({
  tile: { alignItems: 'center', justifyContent: 'center' },
});
