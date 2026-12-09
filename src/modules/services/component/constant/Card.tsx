import React, { memo, useMemo, useState } from 'react';
import { View, Text, StyleSheet, Image } from 'react-native';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import { useNavigation, NavigationProp } from '@react-navigation/native';
import { HomeStackParamList } from '../../navigation/type';
import { useServicesTheme } from '../../utils/useServicesTheme';
import { EarnCoinsRow, RpPriceTag } from '../common/ServicePriceDisplay';
import ServiceCardPressable from '../common/ServiceCardPressable';
import { useCategoryTheme } from '../../theme/serviceTheme';
const fallbackImage = require('../../assete/gov_documet/aadhar card.png');

const DEFAULT_CARD_WIDTH = 172;

const formatCardPrice = (value: string) => {
  const trimmedValue = value.trim();
  const amount = trimmedValue.replace(/^(?:₹\s*)+/, '');
  return /^\d/.test(amount) ? `₹${amount}` : trimmedValue;
};

type Props = {
  title: string;
  image: any;
  price: string;
  oldPrice?: string;
  rating?: number | string;
  users?: string;
  offerPrice?: string;
  coins?: string;
  discount?: string;
  /** RP Price ("₹250"), only while the backend allows redemption for this service. */
  rpPrice?: string | null;
  /** Coins that RP Price uses, from customer_pricing (shown as "with N RP Coins"). */
  rpCoins?: number;
  /** RP Coins earned on completion, only while the backend enables earning. */
  earnCoins?: number;
  cardWidth?: number;
  onPress?: () => void;
};

function Card({
  title,
  image,
  price,
  oldPrice,
  rating,
  users,
  offerPrice,
  coins,
  discount,
  rpPrice,
  rpCoins,
  earnCoins,
  cardWidth = DEFAULT_CARD_WIDTH,
  onPress,
}: Props) {
  const navigation = useNavigation<NavigationProp<HomeStackParamList>>();
  const servicesTheme = useServicesTheme();
  const theme = useCategoryTheme();
  const [imgError, setImgError] = useState(false);
  const parsedRating = Number(rating);
  const hasRating = rating !== undefined && rating !== null && Number.isFinite(parsedRating);
  const displayPrice = formatCardPrice(offerPrice || price);
  const displayOldPrice = oldPrice ? formatCardPrice(oldPrice) : '';
  // 'Get Quote' / 'Enquire Now' are labels, not amounts.
  const isQuote = !displayPrice.startsWith('₹');

  // Same proportional formulas as ServiceGridCard so both card designs stay
  // visually consistent across the app instead of drifting on fixed pixels.
  const calculations = useMemo(() => ({
    imageDynamicSize: Math.round(Math.min(cardWidth * 0.48, 60)),
    borderRadius: 12,
    imageWrapHeight: Math.round(Math.min(Math.max(cardWidth * 0.52, 50), 78)),
    fontSizeLabel: Math.max(11, Math.round(cardWidth * 0.07)),
    fontSizeReview: Math.max(9, Math.round(cardWidth * 0.066)),
    fontSizePrice: Math.max(15, Math.round(cardWidth * 0.1)),
    fontSizeOriginal: Math.max(9, Math.round(cardWidth * 0.065)),
    fontSizeDiscount: Math.max(9, Math.round(cardWidth * 0.07)),
  }), [cardWidth]);

  const handlePress = () => {
    if (onPress) {
      onPress(); // parent navigation
    } else {
      navigation.navigate('PackEnquiryForm', {
        title,
        price: offerPrice || price,
        oldPrice: oldPrice || '',
        coins: coins || '',
      });
    }
  };

  return (
    <ServiceCardPressable
      onPress={handlePress}
      style={[
        styles.card,
        {
          width: cardWidth,
          borderRadius: 16,
          backgroundColor: servicesTheme.isDark ? servicesTheme.appTheme.card : '#FFFFFF',
          borderColor: servicesTheme.isDark ? servicesTheme.appTheme.border : theme.border,
        },
      ]}
    >
      {/* IMAGE */}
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
          source={imgError || !image ? fallbackImage : image}
          style={[
            styles.cardImage,
            { width: calculations.imageDynamicSize, height: calculations.imageDynamicSize },
          ]}
          resizeMode="contain"
          onError={() => setImgError(true)}
        />
      </View>

      <View style={styles.details}>
        <Text
          style={[
            styles.title,
            { fontSize: calculations.fontSizeLabel, color: servicesTheme.appTheme.text },
          ]}
          numberOfLines={2}
          ellipsizeMode="tail"
        >
          {title}
        </Text>

        {(hasRating || !!users) && (
          <View style={styles.ratingRow}>
            {hasRating && <MaterialIcons name="star" size={11} color="#FFC514" />}
            <Text
              style={[
                styles.ratingText,
                { fontSize: calculations.fontSizeReview, color: servicesTheme.appTheme.secondaryText },
              ]}
              numberOfLines={1}
            >
              {hasRating ? `${parsedRating.toFixed(1)}` : ''}
              {!!users ? `(${users})` : ''}
            </Text>
          </View>
        )}

        <View style={styles.priceRow}>
          <Text
            style={[
              styles.price,
              { fontSize: calculations.fontSizePrice, color: servicesTheme.isDark ? servicesTheme.appTheme.text : '#171B27' },
            ]}
            numberOfLines={1}
            adjustsFontSizeToFit
          >
            {/* Service Price: the backend payable before coins, so no "RP" prefix. */}
            {displayPrice}
          </Text>
          {displayOldPrice.length > 0 && !isQuote && (
            <Text
              style={[
                styles.oldPrice,
                { fontSize: calculations.fontSizeOriginal, color: servicesTheme.appTheme.secondaryText },
              ]}
              numberOfLines={1}
              adjustsFontSizeToFit
            >
              {displayOldPrice}
            </Text>
          )}
        </View>
        {rpPrice && !isQuote ? <RpPriceTag rp={{ amount: rpPrice, coins: rpCoins }} /> : null}
        {earnCoins && earnCoins > 0 && !isQuote ? <EarnCoinsRow coins={earnCoins} /> : null}
      </View>
    </ServiceCardPressable>
  );
}

// ✅ Prevent unnecessary re-renders
export default memo(Card);

const styles = StyleSheet.create({
  card: {
    padding: 6,
    borderWidth: 1,
    marginRight: 10,
    justifyContent: 'space-between',
  },
  imageWrap: {
    width: '100%',
    overflow: 'hidden',
    position: 'relative',
    justifyContent: 'center',
    alignItems: 'center',
  },
  cardImage: {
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
    backgroundColor: '#E7F7EE',
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 4,
  },
  discountArrow: {
    color: '#16794A',
    fontWeight: '900',
    marginRight: 1,
  },
  discountText: {
    color: '#16794A',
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
    flexShrink: 1,
    fontWeight: '800',
  },
  rpPrefix: {
    fontWeight: '800',
  },
  oldPrice: {
    flexShrink: 1,
    fontWeight: '700',
    textDecorationLine: 'line-through',
  },
});
