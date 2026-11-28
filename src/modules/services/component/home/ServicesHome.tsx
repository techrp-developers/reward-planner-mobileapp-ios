import React, { useEffect, useRef } from 'react';
import {
  Animated,
  ActivityIndicator,
  View,
  Text,
  StyleSheet,
  Image,
  TouchableOpacity,

} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useQuery } from '@tanstack/react-query';
import type { HomeStackParamList } from '../../navigation/type';

import {
  getAllServiceCategories,
  getServiceByCategory,
} from '../../api/ServiceAPI';
import { prefetchService } from '../../utils/serviceCache';
import { getServiceImageUrl } from '../../utils/serviceImage';
import SkeletonBox from '../constant/SkeletonBox';
import { useServicesTheme } from '../../utils/useServicesTheme';
import CategoryArtwork from '../../external/CategoryArtwork';
import { getExternalServiceProvider, getExternalServicesError, getProviders } from '../../external/api';

type CardType = 'small' | 'wide' | 'narrow';
const SERVICE_CATEGORIES_QUERY_KEY = ['services', 'categories'] as const;
const SERVICE_CATEGORIES_STALE_TIME = 10 * 60 * 1000;

function ServiceHomeSkeleton() {
  const servicesTheme = useServicesTheme();
  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 750, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0, duration: 750, useNativeDriver: true }),
      ]),
    );
    anim.start();
    return () => anim.stop();
  }, [pulse]);

  return (
    <View>
      {/* Row 1: three equal small cards */}
      <View style={styles.row}>
        {[0, 1, 2].map(i => (
          <View key={i} style={[styles.card, styles.smallCard, styles.skeletonCard, { backgroundColor: servicesTheme.colors.surfaceAlt, borderColor: servicesTheme.colors.border }]}>
            <SkeletonBox pulse={pulse} width="65%" height={14} style={styles.skeletonTitle} />
            <SkeletonBox pulse={pulse} width={52} height={52} borderRadius={8} style={styles.skeletonImage} />
          </View>
        ))}
      </View>
      {/* Row 2: wide card + narrow card */}
      <View style={styles.row}>
        <View style={[styles.card, styles.wideCard, styles.skeletonCard, { backgroundColor: servicesTheme.colors.surfaceAlt, borderColor: servicesTheme.colors.border }]}>
          <SkeletonBox pulse={pulse} width="55%" height={14} style={styles.skeletonTitle} />
          <SkeletonBox pulse={pulse} width={76} height={76} borderRadius={8} style={styles.skeletonImage} />
        </View>
        <View style={[styles.card, styles.narrowCard, styles.skeletonCard, { backgroundColor: servicesTheme.colors.surfaceAlt, borderColor: servicesTheme.colors.border }]}>
          <SkeletonBox pulse={pulse} width="70%" height={14} style={styles.skeletonTitle} />
          <SkeletonBox pulse={pulse} width={56} height={56} borderRadius={8} style={styles.skeletonImage} />
        </View>
      </View>
    </View>
  );
}

const Card = ({
  title,
  imageUrl,
  type,
  onPress,
}: {
  title: string;
  imageUrl: string;
  type: CardType;
  onPress?: () => void;
}) => {
  const servicesTheme = useServicesTheme();
  const sizeStyle =
    type === 'wide'
      ? styles.wideCard
      : type === 'narrow'
        ? styles.narrowCard
        : styles.smallCard;

  return (
    <TouchableOpacity
      activeOpacity={0.85}
      onPress={onPress}
      style={[styles.card, sizeStyle, { borderColor: servicesTheme.colors.border }]}
    >
      <LinearGradient
        colors={servicesTheme.gradients.card}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />

      <Text style={[styles.title, { color: servicesTheme.colors.textStrong }]} numberOfLines={2} ellipsizeMode="tail">
        {title}
      </Text>

      <View style={styles.imageWrap}>
        <Image
          source={{ uri: imageUrl }}
          style={[
            styles.cardImage,
            type === 'wide' ? styles.wideImage : styles.smallImage,
          ]}
          resizeMode="contain"
        />
      </View>
    </TouchableOpacity>
  );
};

export default function ServicesHome() {
  const navigation = useNavigation<NativeStackNavigationProp<HomeStackParamList>>();
  const [checkingExternalAvailability, setCheckingExternalAvailability] = React.useState(false);
  const { data: categories = [], isLoading: loading } = useQuery({
    queryKey: SERVICE_CATEGORIES_QUERY_KEY,
    queryFn: async () => {
      const data = await getAllServiceCategories();
      return Array.isArray(data) ? data : [];
    },
    staleTime: SERVICE_CATEGORIES_STALE_TIME,
    gcTime: 30 * 60 * 1000,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
  });

  const openExternal = async () => {
    if (checkingExternalAvailability) return;
    setCheckingExternalAvailability(true);
    try {
      const providers = await getProviders();
      const provider = getExternalServiceProvider(providers);
      if (!provider || provider.isAcceptingEnquiries === false) {
        navigation.navigate('ExternalComingSoon', { providerName: provider?.name || 'United Shine', availability: 'unavailable' });
        return;
      }
      navigation.navigate('ExternalCategories', { providerId: String(provider.id), providerName: provider.name || 'United Shine' });
    } catch (error) {
      const serviceError = getExternalServicesError(error);
      navigation.navigate('ExternalComingSoon', {
        providerName: 'United Shine',
        availability: serviceError.status === 503 && serviceError.code === 'EXTERNAL_SERVICES_NOT_CONFIGURED' ? 'unavailable' : 'could-not-check',
      });
    } finally {
      setCheckingExternalAvailability(false);
    }
  };

  const handleCategoryPress = async (category: any) => {
    const categoryId = Number(category?.id);
    if (!Number.isFinite(categoryId) || categoryId <= 0) {
      return;
    }

    // Mutual Fund category → open calculator grid directly
    const categoryName = String(category?.name || '').toLowerCase();
    if (
      categoryName.includes('mutual fund') ||
      categoryName.includes('mf calculator') ||
      categoryName.includes('mutual fund calculator')
    ) {
      navigation.navigate('MutualFundCalculators');
      return;
    }

    const displayType = String(category?.display_type || 'list').toLowerCase();
    const title = String(category?.name || 'Service');

    const navigateToDirect = (serviceId: number) => {
      // Warm ServiceDescription data before/while transition happens.
      prefetchService(serviceId);
      try {
        navigation.navigate('ServiceDescription', {
          serviceId,
          categoryId,
          title,
        });
      } catch {
        const parentNav = (navigation as any).getParent?.();
        parentNav?.navigate?.('ServiceStack', {
          screen: 'ServiceDescription',
          params: { serviceId, categoryId, title },
        });
      }
    };

    // Prefer local ServiceHomeStack route; fallback to parent AppStack route.
    try {
      if (displayType === 'direct') {
        const directRes = await getServiceByCategory(categoryId);
        const serviceId = Number((directRes as any)?.service?.id || 0);
        if (Number.isFinite(serviceId) && serviceId > 0) {
          navigateToDirect(serviceId);
          return;
        }

        // Last resort for malformed direct response
        navigation.navigate('Government_Document_Screen', { categoryId });
        return;
      }

      navigation.navigate('Government_Document_Screen', { categoryId });
      return;
    } catch {
      const parentNav = (navigation as any).getParent?.();
      parentNav?.navigate?.('ServiceStack', {
        screen: 'Government_Document_Screen',
        params: { categoryId },
      });
    }
  };

  return (
    <View style={styles.container}>
      {loading ? (
        <ServiceHomeSkeleton />
      ) : (
        <View style={styles.row}>
          {categories.map((item, index) => {
            const cardType: CardType = index === 3 ? 'wide' : index === 4 ? 'narrow' : 'small';

            return (
              <Card
                key={item.id}
                title={item.name}

                imageUrl={getServiceImageUrl(item.icon, 'small')}
                type={cardType}
                onPress={() => {
                  handleCategoryPress(item);
                }}
              />
            );
          })}
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Cleaning and Restoration, provided by United Shine" accessibilityState={{ busy: checkingExternalAvailability, disabled: checkingExternalAvailability }} activeOpacity={0.85} disabled={checkingExternalAvailability} onPress={openExternal} style={[styles.card, styles.smallCard]}>
            <LinearGradient colors={['#FFF5D8', '#FFF9EA']} style={StyleSheet.absoluteFill} />
            <Text style={styles.title}>{checkingExternalAvailability ? 'Checking availability…' : 'Cleaning &amp; Restoration'}</Text>
            {checkingExternalAvailability
              ? <ActivityIndicator style={styles.externalArtwork} color="#A27612" />
              : <View style={styles.externalArtwork}><CategoryArtwork item={{ code: 'SPORTS_SHOE' }} size={58} /></View>}
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}
const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 16,
    marginTop: 12,
  },

  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },

  card: {
    borderRadius: 16,
    height: 120,
    marginBottom: 8,
    padding: 12,
    overflow: 'hidden',
    borderWidth: 1.2,
    borderColor: 'rgba(101, 73, 195, 0.18)',
  },

  /* GRID SIZES */
  smallCard: {
    width: '31.5%',
  },

  wideCard: {
    width: '65.5%',
    height: 120,
  },

  narrowCard: {
    width: '31.5%',
  },

  title: {
    fontSize: 13,
    fontWeight: '700',
    color: '#374151',
    lineHeight: 18,
  },

  externalArtwork: { position: 'absolute', right: 1, bottom: 0 },
  imageWrap: {
    position: 'absolute',
    right: 4,
    bottom: 4,
  },

  cardImage: {
    width: 72,
    height: 72,
  },
  smallImage: {
    width: 72,
    height: 72,
  },
  wideImage: {
    width: 150,
    height: 86,
  },
  skeletonCard: {
    backgroundColor: '#F7F7FA',
  },
  skeletonTitle: {
    marginTop: 4,
  },
  skeletonImage: {
    position: 'absolute',
    right: 12,
    bottom: 12,
  },
});
