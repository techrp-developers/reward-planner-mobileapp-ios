import React, { memo, useCallback, useMemo } from 'react';
import {
  ActivityIndicator,
  FlatList,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import LinearGradient from '../common/ServiceGradient';

import type { ServiceItem } from '../../navigation/type';
import { useServiceHome } from '../../hooks/useServiceHome';
import ServiceCardPressable from '../common/ServiceCardPressable';
import { RpPriceTag } from '../common/ServicePriceDisplay';
import CachedImage from '../../../common/components/CachedImage';
import { useServiceHomeNavigation } from '../../hooks/useServiceHomeNavigation';
import type { SectionOf } from '../../types/ServiceHomeTypes';
import { serviceCardAction, legacyServiceToCardItem, type HomeCardItem } from '../../utils/legacyHomeItems';
import { getServicePriceDisplay } from '../../utils/servicePriceDisplay';
import { prefersLightText } from '../../utils/colorContrast';
import { useServicesTheme } from '../../utils/useServicesTheme';
import HomeSectionHeader, { HOME_COLORS, HOME_PAGE_MARGIN, HOME_SECTION_GAP, useHomeAccent } from './HomeSectionHeader';
import { useEnquiryLabels } from '../../hooks/useEnquiryLabels';

const GRID_GAP = 10;


/** Figma pastel pairs (blush, peach, sky, lilac, mint), cycled when the manager set no colour. */
const OFFER_GRADIENTS: Array<[string, string]> = [
  ['#FFEEF3', '#FFDCE7'],
  ['#FFF3E3', '#FFE3C9'],
  ['#EAF3FF', '#D8E8FF'],
  ['#F3EEFF', '#E4D9FF'],
  ['#E9F8F0', '#D3F1E1'],
];
const OFFER_DARK = ['#3A2630', '#3D3024', '#1F2E40', '#2E2840', '#22362A'];

const CardSeparator = () => <View style={styles.cardGap} />;

type DynamicProps = { section: SectionOf<'service_carousel'> };

/** Compact pastel offer card: title, short line, price, illustration, CTA. */
const ExclusiveOfferCard = memo(function ExclusiveOfferCard({ item, index, width, onOpen }: {
  item: HomeCardItem;
  index: number;
  width: number;
  onOpen: (item: HomeCardItem) => void;
}) {
  const { colors, isDark } = useServicesTheme();
  const accent = useHomeAccent();
  const enquiryLabels = useEnquiryLabels();
  const price = item.pricing ? getServicePriceDisplay(item.pricing) : null;
  const managerGradient = !isDark && item.background ? [item.background.from, item.background.to] : null;
  const flat = isDark ? OFFER_DARK[index % OFFER_DARK.length] : item.background_color;
  const gradient = managerGradient ?? (flat ? null : OFFER_GRADIENTS[index % OFFER_GRADIENTS.length]);
  const lightCopy = isDark || prefersLightText(managerGradient ? item.background : item.background_color, HOME_COLORS.text);
  const titleColor = lightCopy ? '#F9FAFB' : HOME_COLORS.text;
  const mutedColor = lightCopy ? colors.muted : '#475467';
  const isEnquiry = price ? price.kind === 'enquiry' : item.cta_label === 'Enquire Now';
  const ctaLabel = serviceCardAction(item);
  const ctaColor = lightCopy ? '#F9FAFB' : accent;

  const body = (
    <>
      {price?.kind === 'price' && price.discountLabel ? (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{price.discountLabel}</Text>
        </View>
      ) : null}
      <Text style={[styles.title, { color: titleColor }]} numberOfLines={2}>{item.title}</Text>
      {item.subtitle ? (
        <Text style={[styles.subtitle, { color: mutedColor }]} numberOfLines={2}>{item.subtitle}</Text>
      ) : null}
      <View style={styles.bottomRow}>
        <View style={styles.priceCol}>
          {price?.kind === 'price' ? (
            <>
              {price.regular ? <Text style={[styles.regular, { color: mutedColor }]}>{price.regular}</Text> : null}
              <Text style={[styles.payable, { color: titleColor }]}>{price.payable}</Text>
              {price.rp ? <RpPriceTag rp={price.rp} size="sm" mutedColor={mutedColor} /> : null}
            </>
          ) : isEnquiry ? (
            <Text style={[styles.enquiry, { color: titleColor }]} numberOfLines={1}>{enquiryLabels.quoteOnRequest}</Text>
          ) : null}
        </View>
        <CachedImage uri={item.image_url} style={styles.art} resizeMode="contain" />
      </View>
      <Text style={[styles.cta, { color: ctaColor }]}>{`${ctaLabel} ›`}</Text>
    </>
  );

  return (
    <ServiceCardPressable
      onPress={() => onOpen(item)}
      style={[styles.cardOuter, { width }]}
      accessibilityLabel={price?.kind === 'price' ? `${item.title}, ${price.payable}` : item.title}
    >
      {gradient ? (
        <LinearGradient colors={gradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.card}>{body}</LinearGradient>
      ) : (
        <View style={[styles.card, { backgroundColor: flat ?? undefined }]}>{body}</View>
      )}
    </ServiceCardPressable>
  );
});

/** Figma Exclusive Offers: white section, compact pastel cards in a horizontal swipe. */
function DynamicExclusiveOffers({ section }: DynamicProps) {
  const openDestination = useServiceHomeNavigation();

  return (
    <View style={styles.dynamicSection}>
      <HomeSectionHeader
        title={section.title}
        subtitle={section.subtitle}
        seeAll={section.see_all}
        onSeeAll={(destination, title) => openDestination(destination, title)}
      />
      <ExclusiveOfferList items={section.items} />
    </View>
  );
}

/** The horizontal swipe of offer cards (about two on screen). */
function ExclusiveOfferList({ items }: { items: HomeCardItem[] }) {
  const { width, fontScale } = useWindowDimensions();
  const openDestination = useServiceHomeNavigation();
  const available = width - HOME_PAGE_MARGIN * 2;
  const cardWidth = Math.min(available, Math.max(184 * fontScale, Math.floor((available - GRID_GAP) / 2)));
  const onOpen = useCallback(
    (item: HomeCardItem) => openDestination(item.navigation, item.title, { displayed: item }),
    [openDestination],
  );
  return (
    <FlatList
        horizontal
      data={items}
      keyExtractor={(item) => item.key}
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.dynamicList}
      ItemSeparatorComponent={CardSeparator}
      decelerationRate="fast"
      snapToInterval={cardWidth + GRID_GAP}
      snapToAlignment="start"
      nestedScrollEnabled
      renderItem={({ item, index }) => <ExclusiveOfferCard item={item} index={index} width={cardWidth} onOpen={onOpen} />}
    />
  );
}


export default function ExclusiveOffers({ section }: Partial<DynamicProps> = {}) {
  return section ? <DynamicExclusiveOffers section={section} /> : <LegacyExclusiveOffers />;
}

/** No published layout: the legacy rows drawn as the same compact offer cards. */
function LegacyExclusiveOffers() {
  const { data, isLoading, error } = useServiceHome();
  const { colors } = useServicesTheme();
  const section = useMemo(() => data?.data?.find(s => s.section_key === 'exclusive_offers') ?? null, [data]);
  const items = useMemo(
    () => ((section?.items as ServiceItem[] | undefined) ?? []).map(legacyServiceToCardItem),
    [section],
  );

  if (isLoading) {
    return (
      <View style={[styles.dynamicSection, styles.loadingBox]}>
        <ActivityIndicator size="small" color={colors.primary} />
      </View>
    );
  }

  if (error || items.length === 0) return null;

  // No static "Up to 50% off" artwork: only offers the backend actually returns are shown.
  return (
    <View style={styles.dynamicSection}>
      <HomeSectionHeader title={section?.title || 'Exclusive Offers'} />
      <ExclusiveOfferList items={items} />
    </View>
  );
}

const styles = StyleSheet.create({
  dynamicSection: { marginTop: HOME_SECTION_GAP },
  dynamicList: { paddingHorizontal: HOME_PAGE_MARGIN },
  loadingBox: { height: 150, justifyContent: 'center', alignItems: 'center' },
  cardGap: { width: GRID_GAP },
  cardOuter: { flexGrow: 1, borderRadius: 16 },
  // One height for the row (two-line titles and one-line titles line up); grows if needed.
  card: { flexGrow: 1, minHeight: 160, borderRadius: 16, padding: 12 },
  badge: {
    alignSelf: 'flex-start',
    backgroundColor: HOME_COLORS.discount,
    borderRadius: 10,
    paddingHorizontal: 7,
    paddingVertical: 2,
    marginBottom: 6,
  },
  badgeText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },
  title: { fontSize: 15, lineHeight: 19, fontWeight: '700' },
  subtitle: { fontSize: 12, lineHeight: 16, marginTop: 3 },
  bottomRow: { flexDirection: 'row', alignItems: 'flex-end', marginTop: 'auto', paddingTop: 4, gap: 6 },
  priceCol: { flex: 1 },
  regular: { fontSize: 12, textDecorationLine: 'line-through' },
  payable: { fontSize: 18, fontWeight: '700', fontVariant: ['tabular-nums'] },
  enquiry: { fontSize: 13, fontWeight: '700' },
  art: { width: 56, height: 56 },
  cta: { marginTop: 4, fontSize: 13, fontWeight: '700' },
});