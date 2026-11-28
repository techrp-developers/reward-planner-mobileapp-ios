import CmsArtworkOverlay from '../../../common/cms/CmsArtworkOverlay';
import CmsImage from '../../../common/cms/CmsImage';
import React from 'react';
import {
  FlatList,
  ImageResizeMode,
  Linking,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Platform,
  StyleSheet,
  StyleProp,
  TouchableOpacity,
  View,
  ViewStyle,
  useWindowDimensions,
} from 'react-native';
import { queryClient } from '../../../../query/queryClient';
import { fetchResolvedZones } from '../../../common/cms/cmsContentApi';
import type { CmsModuleKey, CmsResolvedZones } from '../../../common/cms/cmsContentApi';
import { useModuleContent, moduleContentQueryKey } from '../../../common/cms/useModuleContent';
import { cmsSolidColor } from '../../../common/cms/cmsColor';
import useCmsBannerNavigation from './useCmsBannerNavigation';
import type { CmsOfferImage } from '../../../common/cms/cmsContentApi';

const AUTOPLAY_MS = 3500;
const OFFER_ASPECT_RATIO = 4 / 5;

type OfferSlide = {
  id: string;
  imageUrl: string;
  image: CmsOfferImage;
};

type Props = {
  module?: CmsModuleKey;
  aspectRatio?: number;
  resizeMode?: ImageResizeMode;
  fullWidth?: boolean;
  moduleContent?: CmsResolvedZones | null;
  wrapperStyle?: StyleProp<ViewStyle>;
};

function OffersBanner({
  module = 'product',
  aspectRatio = OFFER_ASPECT_RATIO,
  resizeMode = 'contain',
  fullWidth = false,
  moduleContent: controlledModuleContent,
  wrapperStyle,
}: Props) {
  const { width } = useWindowDimensions();
  const { moduleContent: fetchedModuleContent, dataUpdatedAt } = useModuleContent(module);
  const moduleContent = controlledModuleContent ?? fetchedModuleContent;
  const banner = moduleContent?.offers_banner ?? null;
  const productNavigation = useCmsBannerNavigation(banner, module, controlledModuleContent ? 0 : dataUpdatedAt);
  const useProductNavigation = Platform.OS === 'ios' && module === 'product';
  const listRef = React.useRef<FlatList<OfferSlide>>(null);
  const pauseCyclesRef = React.useRef(0);
  const [activeIndex, setActiveIndex] = React.useState(0);
  const [failedImages, setFailedImages] = React.useState<Record<string, true>>({});

  const itemWidth = fullWidth ? width : width - 32;
  const slides = React.useMemo<OfferSlide[]>(() => {
    if (banner?.content_type !== 'image') {
      return [];
    }

    const images = Array.isArray(banner.images) ? banner.images : [];

    return images
      .filter((image) => image.is_active === 1)
      .slice()
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((image) => ({
        id: String(image.image_id),
        imageUrl: image.image_url,
        image,
      }))
      .filter((slide) => slide.imageUrl && !failedImages[slide.id]);
  }, [banner, failedImages]);

  React.useEffect(() => {
    setActiveIndex(0);
    setFailedImages({});
  }, [banner?.content_id]);

  React.useEffect(() => {
    if (slides.length <= 1) {
      return undefined;
    }

    const interval = setInterval(() => {
      if (pauseCyclesRef.current > 0) {
        pauseCyclesRef.current -= 1;
        return;
      }

      const nextIndex = (activeIndex + 1) % slides.length;
      listRef.current?.scrollToIndex({ index: nextIndex, animated: true });
      setActiveIndex(nextIndex);
    }, AUTOPLAY_MS);

    return () => clearInterval(interval);
  }, [activeIndex, slides.length]);

  React.useEffect(() => {
    if (activeIndex >= slides.length) {
      setActiveIndex(Math.max(slides.length - 1, 0));
    }
  }, [activeIndex, slides.length]);

  if (!banner) {
    return null;
  }

  const fallbackColor = banner.content_type === 'color' ? cmsSolidColor(banner.color_value) : null;
  const showColorFallback = slides.length === 0 && Boolean(fallbackColor);

  if (!slides.length && !showColorFallback) {
    return null;
  }

  const handlePress = () => {
    if (banner.redirect_link) {
      Linking.openURL(banner.redirect_link).catch(() => undefined);
    }
  };

  const handleMomentumEnd = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const nextIndex = Math.round(event.nativeEvent.contentOffset.x / itemWidth);
    setActiveIndex(Math.min(Math.max(nextIndex, 0), slides.length - 1));
  };

  if (showColorFallback) {
    return (
      <View style={[styles.wrapper, wrapperStyle]}>
        <TouchableOpacity
          activeOpacity={banner.redirect_link ? 0.9 : 1}
          disabled={useProductNavigation ? !productNavigation.canPress() : !banner.redirect_link}
          onPress={useProductNavigation ? () => productNavigation.onPress() : handlePress}
          style={[
            styles.colorFallback,
            {
              width: itemWidth,
              aspectRatio,
              backgroundColor: fallbackColor as string,
            },
          ]}
        />
      </View>
    );
  }

  return (
    <View style={[styles.wrapper, wrapperStyle]}>
      <FlatList
        ref={listRef}
        data={slides}
        horizontal
        pagingEnabled
        keyExtractor={(item) => item.id}
        showsHorizontalScrollIndicator={false}
        onScrollBeginDrag={() => {
          pauseCyclesRef.current = 1;
        }}
        onMomentumScrollEnd={handleMomentumEnd}
        getItemLayout={(_, index) => ({
          length: itemWidth,
          offset: itemWidth * index,
          index,
        })}
        renderItem={({ item }) => (
          <TouchableOpacity
            activeOpacity={banner.redirect_link ? 0.9 : 1}
            disabled={useProductNavigation ? !productNavigation.canPress(item.image) : !banner.redirect_link}
            onPress={useProductNavigation ? () => productNavigation.onPress(item.image) : handlePress}
            style={[styles.slide, fullWidth && styles.fullWidthSlide, { width: itemWidth, aspectRatio }]}
          >
            <CmsImage
              source={{ uri: item.imageUrl }}
              style={StyleSheet.absoluteFill}
              resizeMode={resizeMode}
              onError={() => {
                setFailedImages((current) => ({
                  ...current,
                  [item.id]: true,
                }));
              }}
            />
            <CmsArtworkOverlay />
          </TouchableOpacity>
        )}
      />

      {slides.length > 1 ? (
        <View style={styles.dots}>
          {slides.map((slide, index) => (
            <View
              key={slide.id}
              style={[styles.dot, index === activeIndex ? styles.dotActive : null]}
            />
          ))}
        </View>
      ) : null}
    </View>
  );
}

export default React.memo(OffersBanner);

export const prefetchOffersBanner = (module: CmsModuleKey = 'product') =>
  queryClient.prefetchQuery({
    queryKey: moduleContentQueryKey(module),
    queryFn: () => fetchResolvedZones(module),
    staleTime: 5 * 60 * 1000,
  });

const styles = StyleSheet.create({
  wrapper: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 10,
  },
  slide: {
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#F8FAFC',
  },
  fullWidthSlide: {
    borderRadius: 0,
  },
  colorFallback: {
    borderRadius: 12,
  },
  dots: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 6,
    marginTop: 8,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(148,163,184,0.65)',
  },
  dotActive: {
    width: 16,
    backgroundColor: '#111827',
  },
});
