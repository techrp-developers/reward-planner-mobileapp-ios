import { useMemo } from 'react';
import { View, Text, ScrollView, StyleSheet, ActivityIndicator, useWindowDimensions } from 'react-native';
import { SERVICE_SPACE, useCategoryTheme } from '../../theme/serviceTheme';
import { useNavigation } from '@react-navigation/native';
import type { NavigationProp } from '@react-navigation/native';

import Card from './Card';
import { listingPriceFromCustomerPricing } from '../../utils/servicePriceDisplay';
import { useLegacyShowEnquiry } from '../../hooks/useLegacyShowEnquiry';
import { HomeStackParamList, type ServiceItem } from '../../navigation/type';
import { useServiceHome } from '../../hooks/useServiceHome';
import { useServicesTheme } from '../../utils/useServicesTheme';
import { useEnquiryLabels } from '../../hooks/useEnquiryLabels';

const fallbackImg = require('../../assete/gov_documet/aadhar card.png');
/** Matches Card's marginRight. */
const CARD_GAP = 10;

type Props = {
  /** The service being viewed is never recommended to itself. */
  excludeServiceId?: number;
};

const YouMayNeedServicesCarousel = ({ excludeServiceId }: Props = {}) => {
  const navigation = useNavigation<NavigationProp<HomeStackParamList>>();
  const servicesTheme = useServicesTheme();
  const isLegacyEnquiry = useLegacyShowEnquiry();
  const theme = useCategoryTheme();
  const enquiryLabels = useEnquiryLabels();
  const { width } = useWindowDimensions();
  // About 2.2 cards per screen, so the next one visibly peeks in.
  const cardWidth = Math.round(Math.min((width - SERVICE_SPACE.page - CARD_GAP * 2) / 2.2, 190));
  const { data, isLoading, error } = useServiceHome();

  const services = useMemo((): ServiceItem[] => {
    if (!data?.data) return [];
    const section = data.data.find(s => s.section_key === 'featured_services');
    // One card per service, excluding the current one.
    const seen = new Set<number>();
    return ((section?.items as ServiceItem[]) ?? []).filter(item => {
      if (!item?.service_id || item.service_id === excludeServiceId || seen.has(item.service_id)) return false;
      seen.add(item.service_id);
      return true;
    });
  }, [data, excludeServiceId]);

  if (isLoading) {
    return (
      <View style={styles.wrapper}>
        <View style={styles.headerRow}>
          <Text style={[styles.heading, { color: servicesTheme.colors.textStrong }]}>You May Also Need</Text>
        </View>
        <ActivityIndicator size="small" color={theme.primary} style={styles.loader} />
      </View>
    );
  }

  if (error || services.length === 0) return null;

  return (
    <View style={styles.wrapper}>
      <View style={styles.headerRow}>
        <Text style={[styles.heading, { color: servicesTheme.colors.textStrong }]}>You May Also Need</Text>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.scroll}
      >
        {services.map(item => {
          const imageUri = item.variant_image || item.service_image || item.image;
          const imageSource = imageUri ? { uri: imageUri } : fallbackImg;
          // customer_pricing decides strike-through, discount and RP Price; older rows
          // keep the plain listing price with no unconfirmed claims.
          const listing = listingPriceFromCustomerPricing(item.customer_pricing, {
            legacyShowEnquiry: isLegacyEnquiry(item.service_id, item),
          });
          const hasReviews = Number(item.review_count ?? 0) > 0 && Number(item.rating ?? 0) > 0;

          return (
            <Card
              key={`${item.service_id}-${item.variant_id}`}
              cardWidth={cardWidth}
              title={item.name}
              image={imageSource}
              price={listing?.kind === 'price' ? listing.price : listing || item.enquiry ? enquiryLabels.quoteOnRequest : 'View Details'}
              oldPrice={listing?.kind === 'price' ? listing.oldPrice ?? undefined : undefined}
              discount={listing?.kind === 'price' ? listing.discount ?? undefined : undefined}
              rpPrice={listing?.kind === 'price' ? listing.rpPrice : null}
              rpCoins={listing?.kind === 'price' ? listing.rpCoins : undefined}
              earnCoins={listing?.kind === 'price' ? listing.earnCoins ?? undefined : undefined}
              rating={hasReviews ? item.rating : undefined}
              users={hasReviews ? String(item.review_count) : undefined}
              onPress={() =>
                navigation.navigate('ServiceDescription', {
                  serviceId: item.service_id,
                  variantId: item.variant_id || undefined,
                  title: item.name,
                })
              }
            />
          );
        })}
      </ScrollView>
    </View>
  );
};

export default YouMayNeedServicesCarousel;

const styles = StyleSheet.create({
  wrapper: {
    marginTop: 18,
  },
  headerRow: {
    marginHorizontal: 16,
    marginBottom: 10,
  },
  heading: {
    fontSize: 17,
    fontWeight: '800',
    color: '#1F2937',
    letterSpacing: -0.2,
  },
  subheading: {
    fontSize: 12.5,
    color: '#6B7280',
    marginTop: 3,
    fontWeight: '500',
  },
  scroll: {
    paddingHorizontal: 16,
  },
  loader: {
    marginTop: 8,
    marginLeft: 16,
  },
});
