import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useServicesTheme } from '../../utils/useServicesTheme';
import ServiceCardPressable from '../common/ServiceCardPressable';

type Props = {
  title: string;
  planTitle?: string;
  price: string;
  oldPrice?: string;
  selected?: boolean;
  onPress?: () => void;
};

export default function SelectableServiceCard({
  title,
  planTitle,
  price,
  oldPrice,
  selected,
  onPress,
}: Props) {
  const servicesTheme = useServicesTheme();

  return (
    <ServiceCardPressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked: Boolean(selected) }}
      style={[
        styles.card,
        {
          backgroundColor: selected ? servicesTheme.colors.iconBg : servicesTheme.colors.surface,
          borderColor: selected ? servicesTheme.colors.primary : servicesTheme.colors.border,
        },
      ]}
    >
      <CardContent title={title} planTitle={planTitle} price={price} oldPrice={oldPrice} />
    </ServiceCardPressable>
  );
}
function CardContent({
  title,
  planTitle,
  price,
  oldPrice,
}: {
  title: string;
  planTitle?: string;
  price: string;
  oldPrice?: string;
}) {
  const servicesTheme = useServicesTheme();

  return (
    <>
      <Text style={[styles.title, { color: servicesTheme.colors.textStrong }]}>{title}</Text>
      {!!planTitle && (
        <Text style={[styles.planTitle, { color: servicesTheme.colors.muted }]} numberOfLines={2}>{planTitle}</Text>
      )}
      <View style={styles.priceRow}>
        <Text style={[styles.price, { color: servicesTheme.colors.textStrong }]}>{price}</Text>
        {!!oldPrice && <Text style={styles.oldPrice}>{oldPrice}</Text>}
      </View>
    </>
  );
}
const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderRadius: 9,
    minHeight: 44,
    paddingHorizontal: 9,
    paddingVertical: 6,
    minWidth: 126,
    maxWidth: 172,
  },

  title: {
    fontSize: 13,
    fontWeight: '700',
    color: '#374151',
  },

  planTitle: {
    fontSize: 11.5,
    fontWeight: '500',
    color: '#6B7280',
    marginTop: 2,
    lineHeight: 15,
  },

  priceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
    gap: 6,
  },

  price: {
    fontSize: 14,
    fontWeight: '800',
    color: '#111827',
  },

  oldPrice: {
    fontSize: 12,
    color: '#9CA3AF',
    textDecorationLine: 'line-through',
  },
});
