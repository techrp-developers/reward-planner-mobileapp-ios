import React, { useState } from 'react';
import {
  ActivityIndicator,
  Image,
  LayoutAnimation,
  Platform,
  StyleSheet,
  Text,
  UIManager,
  View,
} from 'react-native';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import OfferDetails from '../../../common/order/OfferDetails';
import type { AppliedOffer } from '../../../common/order/appliedOffer';
import { getServiceImageUrl } from '../../utils/serviceImage';
import { useServicesTheme } from '../../utils/useServicesTheme';
import { formatInr } from '../../utils/formatInr';
import { normalizeText, variantLabel } from '../../utils/serviceDetailsContent';
import { useCategoryTheme } from '../../theme/serviceTheme';
import type { ServicePricing } from '../../types/ServiceHomeTypes';
import ServicePriceDisplay from '../common/ServicePriceDisplay';
import ServiceCardPressable from '../common/ServiceCardPressable';

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

export type CartCardProps = {
  offer?: AppliedOffer | null;
  id: string | number;
  serviceName: string;
  variantName: string;
  /** Variant title from the cart API (used as the label when the variant is "Default"). */
  description?: string;
  price: number;
  mrp: number;
  isBundle?: boolean;
  imageUrl?: string;
  documents?: string[];
  onRemove?: () => void;
  onBuyNow?: () => void;
  removing?: boolean;
  buyingNow?: boolean;
  /** Booking Details status for this line (null while unknown). */
  bookingStatus?: 'missing' | 'invalid' | 'complete' | null;
  /** Line customer_pricing (standalone lines only; bundles are priced by the bundle). */
  pricing?: ServicePricing | null;
  /** false: the cart line amount differs from today's catalogue price. */
  priceMatchesCatalogue?: boolean | null;
};

const BOOKING_STATUS = {
  complete: { label: 'Booking details completed', icon: 'check-circle', color: '#15803D' },
  invalid: { label: 'Booking details need attention', icon: 'error-outline', color: '#B45309' },
  missing: { label: 'Booking details not added yet', icon: 'radio-button-unchecked', color: '#6B7280' },
} as const;

const money = (n: number) => formatInr(String(Number.isInteger(n) ? n : n.toFixed(2))) ?? `₹${n}`;

/** Cart line, styled like Service Details cards. */
const CartCard = ({
  offer,
  serviceName,
  variantName,
  description,
  price,
  imageUrl,
  documents,
  onRemove,
  onBuyNow,
  removing = false,
  buyingNow = false,
  bookingStatus = null,
  pricing = null,
  priceMatchesCatalogue = null,
}: CartCardProps) => {
  const { colors } = useServicesTheme();
  const theme = useCategoryTheme();
  const [open, setOpen] = useState(false);
  const docs = Array.isArray(documents) ? documents : [];
  // "Default" variants are named by their title, so the name never repeats.
  const { label, planTitle } = variantLabel({ variant_name: variantName || '', title: description || '' });
  // "Property Tax Name Change" twice reads as a mistake: show the option only when it adds something.
  const showLabel = Boolean(label) && normalizeText(label) !== normalizeText(serviceName);

  const toggleDocs = () => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setOpen(v => !v);
  };

  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <View style={styles.row}>
        <View style={[styles.thumb, { backgroundColor: theme.iconBackground }]}>
          {imageUrl ? (
            <Image source={{ uri: getServiceImageUrl(imageUrl) }} style={styles.thumbImage} resizeMode="contain" />
          ) : (
            <MaterialIcons name="description" size={21} color={theme.iconColor} />
          )}
        </View>
        <View style={styles.body}>
          <Text style={[styles.title, { color: colors.text }]} numberOfLines={2}>{serviceName}</Text>
          {showLabel ? (
            <View style={[styles.chip, { backgroundColor: theme.badgeBg }]}>
              <Text style={[styles.chipText, { color: theme.badgeText }]} numberOfLines={1}>{label}</Text>
            </View>
          ) : null}
          {planTitle ? <Text style={[styles.plan, { color: colors.muted }]} numberOfLines={2}>{planTitle}</Text> : null}
          {/* Catalogue MRP / price / RP only while it matches what this line is charged. */}
          {pricing && priceMatchesCatalogue !== false ? (
            <ServicePriceDisplay pricing={pricing} mode="card" />
          ) : (
            <Text style={[styles.price, { color: colors.text }]}>{money(price)}</Text>
          )}
          {priceMatchesCatalogue === false ? (
            <Text style={[styles.plan, styles.changed]}>Price updated since you added this. Final amount is confirmed on Review & Pay.</Text>
          ) : null}
        </View>
      </View>

      <OfferDetails item={{ offer }} />

      {bookingStatus ? (
        <View style={styles.status}>
          <MaterialIcons name={BOOKING_STATUS[bookingStatus].icon} size={15} color={BOOKING_STATUS[bookingStatus].color} />
          <Text style={[styles.statusText, { color: BOOKING_STATUS[bookingStatus].color }]}>{BOOKING_STATUS[bookingStatus].label}</Text>
        </View>
      ) : null}

      {docs.length || onRemove || onBuyNow ? (
      <View style={[styles.footer, { borderTopColor: colors.divider }]}>
        {docs.length ? (
          <ServiceCardPressable onPress={toggleDocs} style={styles.footerBtn} accessibilityState={{ expanded: open }}>
            <MaterialIcons name="description" size={16} color={colors.muted} />
            <Text style={[styles.footerText, { color: colors.text }]}>Documents ({docs.length})</Text>
            <MaterialIcons name={open ? 'expand-less' : 'expand-more'} size={18} color={theme.iconColor} />
          </ServiceCardPressable>
        ) : <View style={styles.footerSpacer} />}
        <View style={styles.footerActions}>
          {onBuyNow ? (
            <ServiceCardPressable onPress={onBuyNow} disabled={buyingNow} style={styles.footerBtn} accessibilityState={{ disabled: buyingNow, busy: buyingNow }}>
              {buyingNow ? <ActivityIndicator size={14} color={colors.primary} /> : null}
              <Text style={[styles.footerText, { color: colors.primary }]}>Book Now</Text>
            </ServiceCardPressable>
          ) : null}
          {onRemove ? (
            <ServiceCardPressable onPress={onRemove} disabled={removing} style={styles.footerBtn} accessibilityLabel={`Remove ${serviceName}`} accessibilityState={{ disabled: removing, busy: removing }}>
              {removing ? <ActivityIndicator size={14} color="#B91C1C" /> : <MaterialIcons name="delete-outline" size={17} color="#B91C1C" />}
              <Text style={[styles.footerText, styles.remove]}>{removing ? 'Removing…' : 'Remove'}</Text>
            </ServiceCardPressable>
          ) : null}
        </View>
      </View>
      ) : null}

      {open ? (
        <View style={styles.docs}>
          {docs.map((doc, i) => (
            <View key={`${doc}-${i}`} style={styles.docRow}>
              <MaterialIcons name="description" size={14} color={theme.iconColor} />
              <Text style={[styles.docText, { color: colors.text }]}>{doc}</Text>
            </View>
          ))}
          <Text style={[styles.docNote, { color: colors.muted }]}>Upload these after payment.</Text>
        </View>
      ) : null}
    </View>
  );
};

export default React.memo(CartCard);

const styles = StyleSheet.create({
  card: { marginHorizontal: 14, marginTop: 8, borderRadius: 12, borderWidth: 1, overflow: 'hidden' },
  row: { flexDirection: 'row', gap: 8, padding: 10 },
  thumb: { width: 52, height: 52, borderRadius: 12, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  thumbImage: { width: '86%', height: '86%' },
  body: { flex: 1 },
  title: { fontSize: 14, fontWeight: '700', lineHeight: 18 },
  chip: { alignSelf: 'flex-start', borderRadius: 6, paddingHorizontal: 7, paddingVertical: 2, marginTop: 4, maxWidth: '100%' },
  chipText: { fontSize: 12, fontWeight: '600' },
  plan: { fontSize: 12, marginTop: 2 },
  price: { fontSize: 15, fontWeight: '800', marginTop: 4 },
  status: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingBottom: 7 },
  statusText: { fontSize: 12.5, fontWeight: '600' },
  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', borderTopWidth: StyleSheet.hairlineWidth, paddingHorizontal: 5 },
  footerSpacer: { flex: 1 },
  footerActions: { flexDirection: 'row', flexWrap: 'wrap' },
  footerBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 40, paddingHorizontal: 6 },
  footerText: { fontSize: 12.5, fontWeight: '600', flexShrink: 1 },
  remove: { color: '#B91C1C' },
  changed: { color: '#B45309' },
  docs: { paddingHorizontal: 10, paddingBottom: 8 },
  docRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 },
  docText: { flex: 1, fontSize: 13.5 },
  docNote: { fontSize: 12, marginTop: 6 },
});
