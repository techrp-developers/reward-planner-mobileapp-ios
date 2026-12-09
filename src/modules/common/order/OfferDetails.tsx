import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { AppliedOffer } from './appliedOffer';

export default function OfferDetails({ item }: { item: { offer?: AppliedOffer | null } | AppliedOffer | null }) {
  const offer = item && 'offer' in item ? item.offer : item;
  if (!offer) return null;
  const title = String(offer.title ?? offer.name ?? offer.code ?? 'Applied offer');
  const amount = offer.discount_amount ?? offer.discount;
  return (
    <View style={styles.wrap}>
      <Text style={styles.text}>{title}{amount != null ? ` · ₹${amount}` : ''}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginTop: 6, alignSelf: 'flex-start', backgroundColor: '#ECFDF5', borderRadius: 6, paddingHorizontal: 8, paddingVertical: 4 },
  text: { color: '#15803D', fontSize: 12, fontWeight: '600' },
});
