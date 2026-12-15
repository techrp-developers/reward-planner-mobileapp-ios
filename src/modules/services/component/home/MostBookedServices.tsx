import React, { memo, useCallback, useMemo } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import CachedImage from '../../../common/components/CachedImage';
import { useServiceHomeNavigation } from '../../hooks/useServiceHomeNavigation';
import type { SectionOf } from '../../types/ServiceHomeTypes';
import { serviceCardAction, legacyServiceToCardItem, type HomeCardItem } from '../../utils/legacyHomeItems';
import { getServicePriceDisplay } from '../../utils/servicePriceDisplay';
import { EarnCoinsRow, RpPriceTag } from '../common/ServicePriceDisplay';
import ServiceCardPressable from '../common/ServiceCardPressable';
import { prefersLightText } from '../../utils/colorContrast';
import { useServicesTheme } from '../../utils/useServicesTheme';
import HomeSectionHeader, { HOME_COLORS, HOME_SECTION_GAP, useHomeAccent } from './HomeSectionHeader';
import LinearGradient from '../common/ServiceGradient';

import type { ServiceItem } from '../../navigation/type';
import { useServiceHome } from '../../hooks/useServiceHome';
import { useEnquiryLabels } from '../../hooks/useEnquiryLabels';

const CONTAINER_PADDING = 16;


/** Figma card gradients (aqua, peach, lilac, mint, blush), cycled when the manager set no colour. */
const OFFER_CARD_GRADIENTS: Array<[string, string]> = [
  ['#E1FAFA', '#C9F3F6'],
  ['#FFF0DB', '#FFE1C8'],
  ['#F1EAFF', '#E2D6FF'],
  ['#E6F8EC', '#CFF0DA'],
  ['#FFE9F0', '#FFD6E3'],
];
const OFFER_CARD_PALETTE_DARK = ['#1F3640', '#3D3024', '#2E2840', '#22362A', '#3A2630'];
const CUTOUT_SIZE = 22;

type OfferCardProps = {
  item: HomeCardItem;
  index: number;
  /** Colour behind the card, used for the ticket cutouts. */
  pageColor: string;
  onOpen: (item: HomeCardItem) => void;
};

/** Figma 04 coupon card: copy and price left, artwork right, full-width CTA. */
export const ServiceOfferCard = memo(function ServiceOfferCard({ item, index, pageColor, onOpen }: OfferCardProps) {
  const servicesTheme = useServicesTheme();
  const accent = useHomeAccent();
  const enquiryLabels = useEnquiryLabels();
  const price = item.pricing ? getServicePriceDisplay(item.pricing) : null;
  // Manager gradient → manager colour → Figma gradient for this position (stable per index).
  const managerGradient = !servicesTheme.isDark && item.background ? [item.background.from, item.background.to] : null;
  const fill = servicesTheme.isDark
    ? OFFER_CARD_PALETTE_DARK[index % OFFER_CARD_PALETTE_DARK.length]
    : item.background_color;
  const gradient = managerGradient ?? (fill ? null : OFFER_CARD_GRADIENTS[index % OFFER_CARD_GRADIENTS.length]);
  const ctaLabel = serviceCardAction(item);
  // Manager-chosen colours can be dark; switch to light copy when that reads better.
  const lightCopy = servicesTheme.isDark || prefersLightText(managerGradient ? item.background : item.background_color, HOME_COLORS.text);
  const titleColor = lightCopy ? '#F9FAFB' : HOME_COLORS.text;
  const mutedColor = lightCopy ? '#E4E4E7' : '#475467';
  const hasBadge = price?.kind === 'price' && Boolean(price.discountLabel);

  const body = (
    <>
      {price?.kind === 'price' && price.discountLabel ? (
        <View style={offerStyles.badge}>
          <Text style={offerStyles.badgeText}>{price.discountLabel}</Text>
        </View>
      ) : null}

      <View style={offerStyles.topRow}>
        <View style={offerStyles.copy}>
          <Text style={[offerStyles.title, { color: titleColor }]} numberOfLines={2}>{item.title}</Text>
          {item.subtitle ? (
            <Text style={[offerStyles.subtitle, { color: mutedColor }]} numberOfLines={2}>{item.subtitle}</Text>
          ) : null}

          {price?.kind === 'price' ? (
            <View style={offerStyles.priceBlock}>
              <View style={offerStyles.priceRow}>
                {price.regular ? (
                  <Text style={[offerStyles.regular, { color: mutedColor }]}>{price.regular}</Text>
                ) : null}
                <View style={[offerStyles.pricePill, lightCopy && offerStyles.pricePillDark]}>
                  <Text
                    style={[offerStyles.payable, lightCopy ? offerStyles.payableDark : offerStyles.payableLight]}
                    accessibilityLabel={`Price ${price.payable}`}
                  >
                    {price.payable}
                  </Text>
                </View>
              </View>
              {price.rp ? <RpPriceTag rp={price.rp} mutedColor={mutedColor} /> : null}
              {price.earnCoins ? <EarnCoinsRow coins={price.earnCoins} /> : null}
            </View>
          ) : price?.kind === 'enquiry' ? (
            <Text style={[offerStyles.enquiry, { color: titleColor }]} numberOfLines={1}>{enquiryLabels.quoteOnRequest}</Text>
          ) : null}
          {price?.feeNotice ? (
            <Text style={[offerStyles.feeNotice, { color: mutedColor }]} numberOfLines={2}>{price.feeNotice}</Text>
          ) : null}
        </View>

        <View style={[offerStyles.artWrap, hasBadge && offerStyles.artBelowBadge]}>
          <CachedImage uri={item.image_url} style={offerStyles.art} resizeMode="contain" />
        </View>
      </View>

      <View style={[offerStyles.cta, { backgroundColor: accent }]}>
        <Text style={offerStyles.ctaText}>{ctaLabel}</Text>
      </View>

      <View pointerEvents="none" style={[offerStyles.cutout, offerStyles.cutoutLeft, { backgroundColor: pageColor }]} />
      <View pointerEvents="none" style={[offerStyles.cutout, offerStyles.cutoutRight, { backgroundColor: pageColor }]} />
    </>
  );

  return (
    <ServiceCardPressable onPress={() => onOpen(item)} style={offerStyles.outline}>
      {gradient ? (
        <LinearGradient colors={gradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={offerStyles.card}>
          {body}
        </LinearGradient>
      ) : (
        <View style={[offerStyles.card, { backgroundColor: fill }]}>{body}</View>
      )}
    </ServiceCardPressable>
  );
});

type DynamicProps = { section: SectionOf<'service_offer_cards'> };

export function ServiceOfferCardList({ items }: { items: HomeCardItem[] }) {
  const { colors, isDark } = useServicesTheme();
  const openDestination = useServiceHomeNavigation();
  const onOpen = useCallback((item: HomeCardItem) => openDestination(item.navigation, item.title, { displayed: item }), [openDestination]);
  return (
    <View style={offerStyles.list}>
      {items.map((item, index) => (
        <ServiceOfferCard key={item.key} item={item} index={index} pageColor={isDark ? colors.surface : HOME_COLORS.canvas} onOpen={onOpen} />
      ))}
    </View>
  );
}

function DynamicMostBookedServices({ section }: DynamicProps) {
  const openDestination = useServiceHomeNavigation();
  return (
    <View style={offerStyles.section}>
      <HomeSectionHeader
        title={section.title}
        subtitle={section.subtitle}
        seeAll={section.see_all}
        onSeeAll={(destination, title) => openDestination(destination, title)}
      />
      <ServiceOfferCardList items={section.items} />
    </View>
  );
}

export default function MostBookedServices({ section }: Partial<DynamicProps> = {}) {
  return section ? <DynamicMostBookedServices section={section} /> : <LegacyMostBookedServices />;
}

const offerStyles = StyleSheet.create({
  section: { marginTop: HOME_SECTION_GAP },
  list: { paddingHorizontal: CONTAINER_PADDING, gap: 12 },
  outline: { borderRadius: 17 },
  // Grows with longer titles or extra price lines; never a fixed height that clips.
  card: {
    minHeight: 148,
    borderRadius: 16,
    padding: 12,
    overflow: 'visible',
  },
  badge: {
    position: 'absolute',
    top: 14,
    right: 14,
    zIndex: 2,
    backgroundColor: HOME_COLORS.discount,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  badgeText: { color: '#FFFFFF', fontSize: 12.5, fontWeight: '800' },
  topRow: { flexDirection: 'row', alignItems: 'flex-start' },
  copy: { flex: 1, paddingRight: 10 },
  title: { fontSize: 16, lineHeight: 20, fontWeight: '700', letterSpacing: -0.2 },
  subtitle: { fontSize: 12, lineHeight: 16, marginTop: 2 },
  priceBlock: { marginTop: 4, gap: 4 },
  priceRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 10 },
  regular: { fontSize: 12, fontWeight: '500', textDecorationLine: 'line-through' },
  pricePill: {
    backgroundColor: 'rgba(255,255,255,0.65)',
    borderRadius: 14,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  pricePillDark: { backgroundColor: 'rgba(255,255,255,0.08)' },
  payable: { fontSize: 18, lineHeight: 21, fontWeight: '700', fontVariant: ['tabular-nums'] },
  payableLight: { color: '#3D0F4F' },
  payableDark: { color: '#F9FAFB' },
  enquiry: { marginTop: 10, fontSize: 15, fontWeight: '700' },
  feeNotice: { fontSize: 11.5, marginTop: 6, fontStyle: 'italic' },
  // Illustration takes about a third of the card, never stretched.
  artWrap: { width: '30%', maxWidth: 104, height: 76, alignItems: 'center', justifyContent: 'center' },
  artBelowBadge: { marginTop: 24 },
  art: { width: '100%', height: '100%' },
  cta: {
    marginTop: 8,
    minHeight: 44,
    paddingVertical: 8,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  ctaText: { textAlign: 'center', color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  cutout: {
    position: 'absolute',
    top: '44%',
    width: CUTOUT_SIZE,
    height: CUTOUT_SIZE,
    borderRadius: CUTOUT_SIZE / 2,
  },
  cutoutLeft: { left: -CUTOUT_SIZE / 2 },
  cutoutRight: { right: -CUTOUT_SIZE / 2 },
});

/** No published layout: the legacy rows drawn as the same Figma offer cards. */
function LegacyMostBookedServices() {
  const { data, isLoading, error } = useServiceHome();
  const { colors } = useServicesTheme();

  const section = useMemo(() => {
    if (!data?.data || !Array.isArray(data.data)) return null;
    return data.data.find(s => s.section_key === 'popular_services') ?? null;
  }, [data]);
  const items = useMemo(
    () => ((section?.items as ServiceItem[] | undefined) ?? []).map(legacyServiceToCardItem),
    [section],
  );

  if (isLoading) {
    return (
      <View style={[offerStyles.section, styles.loader]}>
        <ActivityIndicator size="small" color={colors.primary} />
      </View>
    );
  }

  if (error || items.length === 0) return null;

  return (
    <View style={offerStyles.section}>
      <HomeSectionHeader title={section?.title || 'Most Booked Services'} />
      <ServiceOfferCardList items={items} />
    </View>
  );
}

const styles = StyleSheet.create({
  loader: { minHeight: 120, justifyContent: 'center', alignItems: 'center' },
});