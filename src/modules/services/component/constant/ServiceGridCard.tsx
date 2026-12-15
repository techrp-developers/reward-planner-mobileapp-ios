import React, { memo, useMemo } from 'react';
import {
  Image,
  ImageSourcePropType,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';

import type { ServiceItem } from '../../navigation/type';
import { useServicesTheme } from '../../utils/useServicesTheme';
import { listingPriceFromCustomerPricing } from '../../utils/servicePriceDisplay';
import { useLegacyShowEnquiry } from '../../hooks/useLegacyShowEnquiry';
import { RpPriceTag } from '../common/ServicePriceDisplay';
import ServiceCardPressable from '../common/ServiceCardPressable';
import { SERVICE_RADIUS, useCategoryTheme } from '../../theme/serviceTheme';
import { useEnquiryLabels } from '../../hooks/useEnquiryLabels';

const fallbackImage = require('../../assete/gov_documet/aadhar card.png');

type Props = {
  item: ServiceItem;
  image?: ImageSourcePropType | null;
  cardWidth: number;
  onPress: (item: ServiceItem) => void;
  /**
   * Preformatted backend prices (dynamic home). When set, the card shows these
   * strings instead of formatting item.price / item.mrp itself.
   */
  priceOverride?: {
    price: string | null;
    oldPrice: string | null;
    discount: string | null;
    emptyLabel: string;
    /** RP Price ("₹250"), only while the backend allows redemption for this service. */
    rpPrice?: string | null;
  };
};

function ServiceGridCard({ item, image, cardWidth, onPress, priceOverride }: Props) {
  const servicesTheme = useServicesTheme();
  const isLegacyEnquiry = useLegacyShowEnquiry();

  const theme = useCategoryTheme();
  const enquiryLabels = useEnquiryLabels();
  const calculations = useMemo(() => ({
    imageDynamicSize: Math.round(Math.min(cardWidth * 0.5, 64)),
    borderRadius: 12,
    imageWrapHeight: Math.round(Math.min(Math.max(cardWidth * 0.6, 50), 84)),
    cardMinHeight: Math.round(Math.min(Math.max(cardWidth * 1.18, 118), 160)),
    fontSizeLabel: Math.max(11, Math.round(cardWidth * 0.07)),
    fontSizeReview: Math.max(9, Math.round(cardWidth * 0.066)),
    fontSizePrice: Math.max(12, Math.round(cardWidth * 0.096)),
    fontSizeDiscount: Math.max(9, Math.round(cardWidth * 0.07)),
  }), [cardWidth]);

  const rating = Number(item.rating ?? 0);
  const reviews = Number(item.review_count ?? 0);
  const price = Number(item.price ?? 0);
  const mrp = Number(item.mrp ?? 0);
  const legacyDiscount =
    item.discount_percent && item.discount_percent > 0
      ? `${item.discount_percent}%`
      : null;
  const listing = listingPriceFromCustomerPricing(item.customer_pricing, {
    legacyShowEnquiry: isLegacyEnquiry(item.service_id, item),
  });
  const pricing = priceOverride ?? (listing?.kind === 'price'
    ? { ...listing, emptyLabel: 'Get Quote' }
    : listing?.kind === 'enquiry'
      ? { price: null, oldPrice: null, discount: null, rpPrice: null, emptyLabel: enquiryLabels.quoteOnRequest }
      : null);
  const discount = pricing ? pricing.discount : legacyDiscount;
  const priceText = pricing ? pricing.price : price > 0 ? `₹${price}` : null;
  const oldPriceText = pricing ? pricing.oldPrice : mrp > price && price > 0 ? `₹${mrp}` : null;
  const emptyPriceLabel = pricing?.emptyLabel ?? 'Get Quote';
  const rpPrice = pricing?.rpPrice;
  const showRating = Number.isFinite(rating) && rating > 0;

  return (
    <ServiceCardPressable
      onPress={() => onPress(item)}
      style={[
        styles.card,
        {
          width: cardWidth,
          minHeight: calculations.cardMinHeight,
          borderRadius: SERVICE_RADIUS.card,
          backgroundColor: servicesTheme.isDark ? servicesTheme.appTheme.card : '#FFFFFF',
          borderColor: servicesTheme.isDark ? servicesTheme.appTheme.border : theme.border,
        },
      ]}
    >
      <View
        style={[
          styles.imageWrap,
          {
            height: calculations.imageWrapHeight,
            borderRadius: calculations.borderRadius,
            backgroundColor: theme.iconBg,
          },
        ]}
      >
        {discount ? (
          <View style={styles.discountBadgeWrap}>
            <View style={styles.discountBadge}>
              <Text style={[styles.discountArrow, { fontSize: calculations.fontSizeDiscount }]}>
                {'\u2193'}
              </Text>
              <Text
                style={[styles.discountText, { fontSize: calculations.fontSizeDiscount }]}
                numberOfLines={1}
              >
                {discount}
              </Text>
            </View>
          </View>
        ) : null}

        <Image
          source={image || fallbackImage}
          style={[
            styles.image,
            {
              width: calculations.imageDynamicSize,
              height: calculations.imageDynamicSize,
            },
          ]}
          resizeMode="contain"
        />
      </View>

      <View style={styles.details}>
        <Text
          style={[
            styles.title,
            {
              fontSize: calculations.fontSizeLabel,
              color: servicesTheme.appTheme.text,
            },
          ]}
          numberOfLines={2}
          ellipsizeMode="tail"
        >
          {item.title || item.name}
        </Text>

        {showRating ? <View style={styles.ratingRow}>
          <MaterialIcons name="star" size={11} color="#FFC514" />
          <Text
            style={[
              styles.ratingText,
              {
                fontSize: calculations.fontSizeReview,
                color: servicesTheme.appTheme.secondaryText,
              },
            ]}
            numberOfLines={1}
          >
            {rating.toFixed(1)}{reviews > 0 ? ` (${reviews})` : ''}
          </Text>
        </View> : null}

        <View style={styles.priceRow}>
          <Text
            style={[
              styles.price,
              {
                fontSize: calculations.fontSizePrice,
                color: servicesTheme.colors.text,
              },
            ]}
            numberOfLines={1}
          >
            {priceText ?? emptyPriceLabel}
          </Text>
          {oldPriceText ? (
            <Text
              style={[
                styles.oldPrice,
                {
                  fontSize: calculations.fontSizePrice,
                  color: servicesTheme.appTheme.secondaryText,
                },
              ]}
              numberOfLines={1}
            >
              {oldPriceText}
            </Text>
          ) : null}
        </View>
        {rpPrice ? <RpPriceTag rp={{ amount: rpPrice, coins: listing?.kind === 'price' && !priceOverride ? listing.rpCoins : undefined }} /> : null}
      </View>
    </ServiceCardPressable>
  );
}

export default memo(ServiceGridCard);

const styles = StyleSheet.create({
  // Thin tinted border instead of a drop shadow.
  card: {
    padding: 6,
    borderWidth: 1,
    justifyContent: 'space-between',
  },
  imageWrap: {
    width: '100%',
    overflow: 'hidden',
    position: 'relative',
    justifyContent: 'center',
    alignItems: 'center',
  },
  image: {
    alignSelf: 'center',
  },
  discountBadgeWrap: {
    position: 'absolute',
    top: 6,
    left: 6,
    zIndex: 10,
  },
  discountBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EAF8EF',
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 4,
  },
  discountArrow: {
    color: '#16A34A',
    fontWeight: '900',
    marginRight: 1,
  },
  discountText: {
    color: '#16A34A',
    fontWeight: '700',
  },
  details: {
    flex: 1,
    marginTop: 5,
  },
  title: {
    flexShrink: 1,
    minHeight: 32,
    fontWeight: '700',
    lineHeight: 16,
  },
  ratingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 18,
    marginTop: 3,
  },
  ratingText: {
    marginLeft: 3,
    fontWeight: '700',
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    width: '100%',
    marginTop: 4,
    columnGap: 6,
    rowGap: 3,
  },
  price: {
    fontWeight: '800',
  },
  oldPrice: {
    textDecorationLine: 'line-through',
    fontWeight: '700',
  },
});
