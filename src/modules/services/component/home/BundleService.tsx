import { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  ScrollView,
  useWindowDimensions,
  Image,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import LinearGradient from '../common/ServiceGradient';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { HomeStackParamList } from '../../navigation/type';
import { useServiceBundles } from '../../hooks/useServiceBundles';
import { useServicesTheme } from '../../utils/useServicesTheme';
import CachedImage from '../../../common/components/CachedImage';
import { useServiceHomeNavigation } from '../../hooks/useServiceHomeNavigation';
import type { HomeBundleItem, SectionOf } from '../../types/ServiceHomeTypes';
import { discountPercentLabel, getBundlePriceDisplay } from '../../utils/servicePriceDisplay';
import { formatInr } from '../../utils/formatInr';
import HomeSectionHeader, { HOME_COLORS, HOME_GRID_GAP, HOME_PAGE_MARGIN, HOME_SECTION_GAP, useHomeAccent } from './HomeSectionHeader';
import { SERVICE_RADIUS, useThemeFor } from '../../theme/serviceTheme';
import { useEnquiryLabels } from '../../hooks/useEnquiryLabels';

const fallbackImage = require('../../assete/service/PackBanner.png');


type BundleSectionProps = { section: SectionOf<'bundle_horizontal_cards'> };

/** Soft pack gradients (lilac, peach, aqua, mint), cycled when the manager set no colour. */
const PACK_GRADIENTS: Array<[string, string]> = [
  ['#F3EEFF', '#E3D8FF'],
  ['#FFF3E3', '#FFE2C6'],
  ['#E6F8FA', '#CDEFF4'],
  ['#EAF8EF', '#D4F0DE'],
];

const BundlePackCard = ({
  item,
  index,
  width,
  onOpen,
}: {
  item: HomeBundleItem;
  index: number;
  width: number;
  onOpen: (item: HomeBundleItem) => void;
}) => {
  const servicesTheme = useServicesTheme();
  const theme = useThemeFor({ key: 'bundles' });
  const accent = useHomeAccent();
  const enquiryLabels = useEnquiryLabels();
  const price = getBundlePriceDisplay(item.pricing);
  const isDark = servicesTheme.isDark;
  const textColor = isDark ? servicesTheme.colors.text : HOME_COLORS.text;
  const mutedColor = isDark ? servicesTheme.colors.muted : HOME_COLORS.muted;
  const discount = item.pricing.is_offer && item.pricing.discount_percent !== null
    ? discountPercentLabel(item.pricing.discount_percent, item.pricing.from_price)
    : null;
  // Struck only when the backend sends a separate total that differs from the pack price.
  const individual = price?.kind === 'price' ? formatInr(item.pricing.individual_total ?? null) : null;
  const showIndividual = Boolean(individual) && price?.kind === 'price' && individual !== price.amount;
  const services = item.services ?? [];
  const count = item.service_count ?? (services.length || null);
  const ctaLabel = price?.kind === 'enquiry' ? 'Enquire Now' : item.cta_label || 'View Package';

  const body = (
    <>
      <View style={dynamicStyles.top}>
        <View style={dynamicStyles.copy}>
          {item.label ? (
            <Text style={[dynamicStyles.label, { color: theme.accentText }]} numberOfLines={1}>{item.label.toUpperCase()}</Text>
          ) : null}
          <Text style={[dynamicStyles.title, { color: textColor }]} numberOfLines={2}>{item.title}</Text>
          {count ? (
            <Text style={[dynamicStyles.count, { color: mutedColor }]}>{`${count} service${count === 1 ? '' : 's'} included`}</Text>
          ) : item.subtitle ? (
            <Text style={[dynamicStyles.count, { color: mutedColor }]} numberOfLines={2}>{item.subtitle}</Text>
          ) : null}
        </View>
        <CachedImage uri={item.image_url} fallbackSource={fallbackImage} style={dynamicStyles.art} resizeMode="contain" />
      </View>

      {services.length ? (
        <View style={dynamicStyles.chips}>
          {services.slice(0, 3).map(name => (
            <View key={name} style={[dynamicStyles.chip, isDark && dynamicStyles.chipDark]}>
              <Text style={[dynamicStyles.chipText, { color: textColor }]} numberOfLines={1}>{name}</Text>
            </View>
          ))}
          {services.length > 3 ? (
            <Text style={[dynamicStyles.more, { color: mutedColor }]}>{`+${services.length - 3}`}</Text>
          ) : null}
        </View>
      ) : null}

      <View style={dynamicStyles.footer}>
        <View style={dynamicStyles.priceCol}>
          {price?.kind === 'price' ? (
            <>
              <View style={dynamicStyles.priceRow}>
                {showIndividual ? <Text style={[dynamicStyles.individual, { color: mutedColor }]}>{individual}</Text> : null}
                {discount ? (
                  <View style={dynamicStyles.badge}><Text style={dynamicStyles.badgeText}>{`${discount}% OFF`}</Text></View>
                ) : null}
              </View>
              <Text style={[dynamicStyles.price, { color: textColor }]}>
                {price.prefix ? <Text style={dynamicStyles.pricePrefix}>{price.prefix}</Text> : null}
                {price.amount}
              </Text>
              {price.basisNote ? (
                <Text style={[dynamicStyles.basis, { color: mutedColor }]}>{price.basisNote}</Text>
              ) : null}
            </>
          ) : price?.kind === 'enquiry' ? (
            <Text style={[dynamicStyles.enquiry, { color: textColor }]} numberOfLines={1}>{enquiryLabels.quoteOnRequest}</Text>
          ) : null}
        </View>
        <View style={[dynamicStyles.cta, { backgroundColor: accent }]}>
          <Text style={dynamicStyles.ctaText}>{ctaLabel}</Text>
        </View>
      </View>
    </>
  );

  const flat = isDark ? (index % 2 ? theme.backgroundAlt : theme.background) : item.background_color;
  return (
    <TouchableOpacity
      activeOpacity={0.88}
      onPress={() => onOpen(item)}
      accessibilityRole="button"
      accessibilityLabel={`${item.title}${count ? `, ${count} services` : ''}${price?.kind === 'price' ? `, ${price.prefix}${price.amount}` : ''}`}
      style={[dynamicStyles.cardOuter, { width }]}
    >
      {flat ? (
        <View style={[dynamicStyles.card, { backgroundColor: flat }]}>{body}</View>
      ) : (
        <LinearGradient colors={PACK_GRADIENTS[index % PACK_GRADIENTS.length]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={dynamicStyles.card}>
          {body}
        </LinearGradient>
      )}
    </TouchableOpacity>
  );
};

/** Figma 05: horizontal pastel pack cards; the next card peeks in. */
function DynamicBundleService({ section }: BundleSectionProps) {
  const { width } = useWindowDimensions();
  const openDestination = useServiceHomeNavigation();
  const cardWidth = Math.round(Math.min(width * 0.82, 340));
  const onOpen = (item: HomeBundleItem) => openDestination(item.navigation, item.title);

  return (
    <View style={dynamicStyles.section}>
      <HomeSectionHeader
        title={section.title}
        subtitle={section.subtitle}
        seeAll={section.see_all}
        onSeeAll={(destination, title) => openDestination(destination, title)}
      />
      <FlatList
        horizontal
        data={section.items}
        keyExtractor={(item) => item.key}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={dynamicStyles.list}
        decelerationRate="fast"
        snapToInterval={cardWidth + HOME_GRID_GAP}
        snapToAlignment="start"
        renderItem={({ item, index }) => (
          <BundlePackCard item={item} index={index} width={cardWidth} onOpen={onOpen} />
        )}
      />
    </View>
  );
}

export default function BundleService({ section }: Partial<BundleSectionProps> = {}) {
  return section ? <DynamicBundleService section={section} /> : <LegacyBundleService />;
}

const dynamicStyles = StyleSheet.create({
  section: { marginTop: HOME_SECTION_GAP },
  list: { paddingHorizontal: HOME_PAGE_MARGIN, gap: HOME_GRID_GAP },
  cardOuter: { flexGrow: 1, borderRadius: SERVICE_RADIUS.card },
  // No border: colour and spacing carry the card (Figma).
  card: { flexGrow: 1, minHeight: 185, borderRadius: SERVICE_RADIUS.card, padding: 12 },
  top: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  copy: { flex: 1 },
  label: { fontSize: 11, fontWeight: '700', letterSpacing: 0.4, marginBottom: 2 },
  title: { fontSize: 16, lineHeight: 20, fontWeight: '700' },
  count: { fontSize: 12.5, lineHeight: 17, marginTop: 3 },
  art: { width: 72, height: 64 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginTop: 8 },
  chip: { backgroundColor: 'rgba(255,255,255,0.7)', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 4, maxWidth: '48%' },
  chipDark: { backgroundColor: 'rgba(255,255,255,0.08)' },
  chipText: { fontSize: 11.5, fontWeight: '600' },
  more: { fontSize: 11.5, fontWeight: '600' },
  footer: { flexGrow: 1, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginTop: 8, gap: 8 },
  priceCol: { flex: 1 },
  priceRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  individual: { fontSize: 12.5, textDecorationLine: 'line-through' },
  badge: { backgroundColor: HOME_COLORS.discount, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 1 },
  badgeText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },
  price: { fontSize: 20, fontWeight: '800', fontVariant: ['tabular-nums'] },
  pricePrefix: { fontSize: 12.5, fontWeight: '600' },
  basis: { fontSize: 11, marginTop: 1 },
  enquiry: { fontSize: 14, fontWeight: '700' },
  cta: { minHeight: 44, borderRadius: 10, paddingVertical: 8, paddingHorizontal: 10, alignItems: 'center', justifyContent: 'center', maxWidth: '52%' },
  ctaText: { textAlign: 'center', color: '#FFFFFF', fontSize: 13.5, fontWeight: '700' },
});

const PACK_TYPE_MAP: { [key: number]: 'home' | 'married' | 'job' } = {
  1: 'home',
  2: 'married',
  3: 'job',
};

type NavProp = NativeStackNavigationProp<HomeStackParamList>;

type BundleCardProps = {
  title: string;
  description: string;
  price: string;
  oldPrice: string;
  imageUrl?: string;
  onPress: () => void;
  servicesTheme: ReturnType<typeof useServicesTheme>;
};

const parseBundleServices = (description: string) =>
  String(description || '')
    .split('|')
    .map((item) => item.trim())
    .filter(Boolean);

const formatBundlePrice = (value: string | number) => {
  const amount = Number(String(value || '').replace(/[^0-9.]/g, ''));
  if (!Number.isFinite(amount) || amount <= 0) return '';

  return amount.toLocaleString('en-IN', {
    maximumFractionDigits: amount % 1 === 0 ? 0 : 2,
    minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
  });
};

const getServiceIcon = (label: string) => {
  const normalized = label.toLowerCase();

  if (normalized.includes('rent')) return 'home-work';
  if (normalized.includes('mseb') || normalized.includes('electric')) return 'bolt';
  if (normalized.includes('tax') || normalized.includes('property')) return 'account-balance';
  if (normalized.includes('aadhar') || normalized.includes('aadhaar')) return 'badge';
  if (normalized.includes('pan')) return 'credit-card';
  if (normalized.includes('passport')) return 'travel-explore';
  if (normalized.includes('marriage')) return 'favorite-border';
  if (normalized.includes('insurance')) return 'health-and-safety';

  return 'description';
};

const getShortServiceName = (label: string) => {
  const normalized = label.toLowerCase();

  if (normalized.includes('property tax')) return 'Property Tax';
  if (normalized.includes('mseb')) return 'MSEB';
  if (normalized.includes('name change')) return label.replace(/name change/ig, '').trim() || label;
  if (normalized.includes('aadhar card')) return 'Aadhar';
  if (normalized.includes('aadhaar card')) return 'Aadhaar';
  if (normalized.includes('pan card')) return 'PAN';
  if (normalized.includes('health insurance')) return 'Insurance';

  return label.length > 13 ? `${label.slice(0, 12).trim()}...` : label;
};

/**
 * Compact package card on the bundles theme: name, included-service count and
 * chips, backend bundle price (struck original only when the backend sends a
 * higher one), View Package, and the bundle artwork on the right.
 */
function BundleCard({
  title,
  description,
  price,
  oldPrice,
  imageUrl,
  onPress,
  servicesTheme,
  width,
}: BundleCardProps & { width: number }) {
  const [imgError, setImgError] = useState(false);
  const theme = useThemeFor({ key: 'bundles' });
  const services = useMemo(() => parseBundleServices(description), [description]);
  const displayPrice = formatBundlePrice(price);
  const displayOldPrice = formatBundlePrice(oldPrice);
  const showOld = Boolean(displayOldPrice) && Number(String(oldPrice).replace(/[^0-9.]/g, '')) > Number(String(price).replace(/[^0-9.]/g, ''));
  const shown = services.slice(0, 4);

  return (
    <TouchableOpacity
      activeOpacity={0.88}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${title}${services.length ? `, ${services.length} services` : ''}${displayPrice ? `, \u20B9${displayPrice}` : ''}`}
      style={[styles.cardOuter, { width }]}
    >
      <LinearGradient
        colors={theme.headerGradient}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[styles.card, { borderColor: theme.border }]}
      >
        <View style={styles.cardTop}>
          <View style={styles.textContainer}>
            <Text style={[styles.cardTitle, { color: servicesTheme.colors.textStrong }]} numberOfLines={2}>
              {title}
            </Text>
            {services.length ? (
              <Text style={[styles.cardDesc, { color: theme.accentText }]}>
                {services.length} service{services.length === 1 ? '' : 's'} included
              </Text>
            ) : null}
          </View>
          <View style={[styles.imageContainer, { backgroundColor: servicesTheme.isDark ? theme.iconBg : 'rgba(255,255,255,0.7)' }]}>
            <Image
              source={!imgError && imageUrl ? { uri: imageUrl } : fallbackImage}
              style={styles.bundleImage}
              resizeMode="contain"
              onError={(event) => {
                __DEV__ && console.log('BundleCard image error:', event.nativeEvent.error, 'url:', imageUrl);
                setImgError(true);
              }}
            />
          </View>
        </View>

        {shown.length > 0 ? (
          <View style={styles.chipRow}>
            {shown.map((service) => (
              <View key={service} style={[styles.serviceChip, { backgroundColor: servicesTheme.isDark ? theme.iconBg : '#FFFFFF' }]}>
                <MaterialIcons name={getServiceIcon(service)} size={12} color={theme.primary} />
                <Text style={[styles.serviceChipText, { color: servicesTheme.colors.text }]} numberOfLines={1}>
                  {getShortServiceName(service)}
                </Text>
              </View>
            ))}
            {services.length > shown.length ? (
              <Text style={[styles.moreChip, { color: servicesTheme.colors.muted }]}>+{services.length - shown.length}</Text>
            ) : null}
          </View>
        ) : null}

        <View style={styles.footerRow}>
          <View style={styles.priceRow}>
            {!!displayPrice && (
              <Text style={[styles.bundlePrice, { color: servicesTheme.colors.text }]}>
                {'\u20B9'}{displayPrice}
              </Text>
            )}
            {showOld && (
              <Text style={[styles.bundleOldPrice, { color: servicesTheme.colors.subtle }]}>
                {'\u20B9'}{displayOldPrice}
              </Text>
            )}
          </View>
          <View style={[styles.cta, { backgroundColor: theme.button }]}>
            <Text style={[styles.ctaText, { color: theme.buttonText }]}>View Package</Text>
            <MaterialIcons name="arrow-forward" size={14} color={theme.buttonText} />
          </View>
        </View>
      </LinearGradient>
    </TouchableOpacity>
  );
}

function LegacyBundleService() {
  const navigation = useNavigation<NavProp>();
  const servicesTheme = useServicesTheme();
  const { width } = useWindowDimensions();
  const { data, isLoading } = useServiceBundles();
  const single = (data?.length ?? 0) <= 1;
  // One bundle fills the row; several scroll sideways with the next one peeking in.
  const cardWidth = single ? width - HOME_PAGE_MARGIN * 2 : Math.round(Math.min(width * 0.82, 340));

  if (isLoading) {
    return (
      <View style={styles.container}>
        <Text style={[styles.mainHeading, { color: servicesTheme.colors.text }]}>Bundle Services</Text>
        <ActivityIndicator size="small" color={servicesTheme.colors.primary} style={styles.loader} />
      </View>
    );
  }

  if (!data || data.length === 0) return null;

  return (
    <View style={styles.container}>
      <Text style={[styles.mainHeading, { color: servicesTheme.colors.text }]} accessibilityRole="header">Bundle Services</Text>

      <ScrollView
        horizontal
        scrollEnabled={!single}
        showsHorizontalScrollIndicator={false}
        decelerationRate="fast"
        snapToInterval={cardWidth + HOME_GRID_GAP}
        snapToAlignment="start"
        contentContainerStyle={styles.legacyList}
      >
        {data.map((item) => (
          <BundleCard
            key={item.id}
            title={item.name}
            description={item.description}
            price={item.bundle_price}
            oldPrice={item.original_price}
            imageUrl={item.banner_image || undefined}
            servicesTheme={servicesTheme}
            width={cardWidth}
            onPress={() =>
              navigation.navigate('PackScreen', {
                packType: PACK_TYPE_MAP[item.id] ?? 'home',
                bundleId: item.id,
                title: item.name,
              })
            }
          />
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginTop: HOME_SECTION_GAP,
  },
  mainHeading: {
    fontSize: 18,
    lineHeight: 22,
    fontWeight: '700',
    letterSpacing: -0.2,
    marginBottom: 16,
    paddingHorizontal: HOME_PAGE_MARGIN,
  },
  legacyList: {
    paddingHorizontal: HOME_PAGE_MARGIN,
    gap: HOME_GRID_GAP,
  },
  cardOuter: {
    flexGrow: 1,
    borderRadius: SERVICE_RADIUS.card,
  },
  card: {
    flexGrow: 1,
    minHeight: 185,
    borderRadius: SERVICE_RADIUS.card,
    borderWidth: 1,
    padding: 12,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  textContainer: {
    flex: 1,
  },
  cardTitle: {
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '700',
  },
  cardDesc: {
    fontSize: 12.5,
    fontWeight: '700',
    marginTop: 3,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
    marginTop: 8,
  },
  serviceChip: {
    minHeight: 22,
    maxWidth: 120,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  serviceChipText: {
    flexShrink: 1,
    marginLeft: 4,
    fontSize: 11,
    fontWeight: '700',
  },
  moreChip: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  footerRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginTop: 8,
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    flexWrap: 'wrap',
    columnGap: 6,
    flexShrink: 1,
  },
  bundlePrice: {
    fontSize: 20,
    fontWeight: '800',
  },
  bundleOldPrice: {
    fontSize: 13,
    fontWeight: '600',
    textDecorationLine: 'line-through',
  },
  cta: {
    minHeight: 44,
    maxWidth: '52%',
    borderRadius: SERVICE_RADIUS.button,
    paddingHorizontal: 12,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  ctaText: {
    flexShrink: 1,
    textAlign: 'center',
    fontSize: 13,
    fontWeight: '700',
  },
  imageContainer: {
    width: 64,
    height: 64,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bundleImage: {
    width: 64,
    height: 64,
  },
  loader: {
    marginVertical: 20,
  },
});
