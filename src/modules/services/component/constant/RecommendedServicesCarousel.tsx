import { useMemo } from 'react';
import { View, Text, ScrollView, StyleSheet, ActivityIndicator } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NavigationProp } from '@react-navigation/native';

import Card from './Card';
import { listingPriceFromCustomerPricing } from '../../utils/servicePriceDisplay';
import { useLegacyShowEnquiry } from '../../hooks/useLegacyShowEnquiry';
import { formatInr } from '../../utils/formatInr';
import { HomeStackParamList, type ServiceItem } from '../../navigation/type';
import { useServiceHome } from '../../hooks/useServiceHome';
import { useServicesTheme } from '../../utils/useServicesTheme';
import { useEnquiryLabels } from '../../hooks/useEnquiryLabels';

const fallbackImg = require('../../assete/gov_documet/aadhar card.png');

type RecommendedServicesCarouselProps = {
  title?: string;
  subtitle?: string;
};

const RecommendedServicesCarousel = ({
  title = 'Recommended for you',
  subtitle = "Picked based on what's popular",
}: RecommendedServicesCarouselProps) => {
  const navigation = useNavigation<NavigationProp<HomeStackParamList>>();
  const servicesTheme = useServicesTheme();
  const isLegacyEnquiry = useLegacyShowEnquiry();
  const enquiryLabels = useEnquiryLabels();
  const { data, isLoading, error } = useServiceHome();

  const services = useMemo((): ServiceItem[] => {
    if (!data?.data) return [];
    const section = data.data.find(s => s.section_key === 'popular_services');
    return (section?.items as ServiceItem[]) ?? [];
  }, [data]);

  if (isLoading) {
    return (
      <View style={styles.wrapper}>
        <View style={styles.headerRow}>
          <Text style={[styles.heading, { color: servicesTheme.colors.textStrong }]}>{title}</Text>
          <Text style={[styles.subheading, { color: servicesTheme.colors.muted }]}>{subtitle}</Text>
        </View>
        <ActivityIndicator size="small" color="#8665FF" style={styles.loader} />
      </View>
    );
  }

  if (error || services.length === 0) return null;

  return (
    <View style={styles.wrapper}>
      <View style={styles.headerRow}>
        <Text style={[styles.heading, { color: servicesTheme.colors.textStrong }]}>{title}</Text>
        <Text style={[styles.subheading, { color: servicesTheme.colors.muted }]}>{subtitle}</Text>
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
          // keep their plain listing price with no unconfirmed claims.
          const listing = listingPriceFromCustomerPricing(item.customer_pricing, {
            legacyShowEnquiry: isLegacyEnquiry(item.service_id, item),
          });

          return (
            <Card
              key={`${item.service_id}-${item.variant_id}`}
              title={item.name}
              image={imageSource}
              price={listing ? (listing.kind === 'price' ? listing.price : enquiryLabels.quoteOnRequest) : item.price > 0 ? (formatInr(String(item.price)) ?? `₹${item.price}`) : enquiryLabels.quoteOnRequest}
              oldPrice={listing?.kind === 'price' ? listing.oldPrice ?? undefined : undefined}
              rpPrice={listing?.kind === 'price' ? listing.rpPrice : null}
              rpCoins={listing?.kind === 'price' ? listing.rpCoins : undefined}
              earnCoins={listing?.kind === 'price' ? listing.earnCoins ?? undefined : undefined}
              rating={item.rating}
              users={String(item.review_count ?? 0)}
              discount={listing?.kind === 'price' ? listing.discount ?? undefined : undefined}
              onPress={() =>
                navigation.navigate('ServiceDescription', {
                  serviceId: item.service_id,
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

export default RecommendedServicesCarousel;

const styles = StyleSheet.create({
  wrapper: {
    marginTop: 22,
  },
  headerRow: {
    marginHorizontal: 16,
    marginBottom: 14,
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
