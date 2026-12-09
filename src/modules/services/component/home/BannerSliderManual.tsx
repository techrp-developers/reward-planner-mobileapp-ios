import React, { useEffect, useState, useMemo } from 'react';
import {
  View,
  ScrollView,
  StyleSheet,
  Dimensions,
  NativeSyntheticEvent,
  NativeScrollEvent,
  Image,
  TouchableOpacity,
  ActivityIndicator,
  Text,
  useWindowDimensions,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NavigationProp } from '@react-navigation/native';
import { HomeStackParamList, type BannerItem } from '../../navigation/type';
import { useServiceHome } from '../../hooks/useServiceHome';
import CachedImage from '../../../common/components/CachedImage';
import { useServiceHomeNavigation } from '../../hooks/useServiceHomeNavigation';
import type { HomeBannerItem, SectionOf } from '../../types/ServiceHomeTypes';
import { HOME_PAGE_MARGIN, useHomeAccent } from './HomeSectionHeader';

const BANNER_FALLBACK_RATIO = 16 / 7;

type DynamicProps = { section: SectionOf<'banner_carousel'> };

/** Figma 01: full-width artwork (16:7 by spec), one per page, dots below. */
function DynamicBannerSlider({ section }: DynamicProps) {
  const { width: windowWidth } = useWindowDimensions();
  const [pageWidth, setPageWidth] = useState(windowWidth);
  const [activeIndex, setActiveIndex] = useState(0);
  const openDestination = useServiceHomeNavigation();
  const accent = useHomeAccent();
  const banners = section.items;
  const firstUrl = banners[0]?.image_url;
  const [naturalRatio, setNaturalRatio] = useState<number | null>(null);
  // Artwork carries its own text, so it must never be cropped. Size the
  // carousel from the first banner's real proportions (uploads don't always
  // match the 16:7 hint); the hint only holds the space until that's known.
  useEffect(() => {
    let active = true;
    setNaturalRatio(null);
    if (firstUrl) {
      Image.getSize(
        firstUrl,
        (w, h) => { if (active && w > 0 && h > 0) setNaturalRatio(Math.min(Math.max(w / h, 1.2), 3)); },
        () => undefined,
      );
    }
    return () => { active = false; };
  }, [firstUrl]);
  const ratio = naturalRatio ?? section.aspect_ratio ?? BANNER_FALLBACK_RATIO;
  const multiple = banners.length > 1;

  const onMomentumEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const index = Math.round(e.nativeEvent.contentOffset.x / Math.max(pageWidth, 1));
    setActiveIndex(Math.min(Math.max(index, 0), banners.length - 1));
  };

  const renderBanner = (banner: HomeBannerItem) => (
    <View key={banner.key} style={[dynamicStyles.page, { width: pageWidth }]}>
      <TouchableOpacity
        activeOpacity={0.9}
        disabled={!banner.navigation}
        onPress={() => openDestination(banner.navigation, banner.title)}
        style={[dynamicStyles.banner, { aspectRatio: ratio }]}
        accessibilityRole={banner.navigation ? 'button' : 'image'}
        accessibilityLabel={banner.title || 'Service banner'}
      >
        {/* Text baked into the artwork is never cropped; a banner whose shape differs from the first is letterboxed. */}
        <CachedImage
          uri={banner.image_url}
          style={StyleSheet.absoluteFill}
          resizeMode={banner.text_in_artwork ? 'contain' : 'cover'}
        />
        {!banner.text_in_artwork ? (
          <View style={dynamicStyles.copy} pointerEvents="none">
            {banner.title ? (
              <Text style={dynamicStyles.copyTitle} numberOfLines={2}>{banner.title}</Text>
            ) : null}
            {banner.subtitle ? (
              <Text style={dynamicStyles.copySubtitle} numberOfLines={2}>{banner.subtitle}</Text>
            ) : null}
            {banner.cta_label ? (
              <View style={[dynamicStyles.copyCta, { backgroundColor: accent }]}>
                <Text style={dynamicStyles.copyCtaText} numberOfLines={1}>{`${banner.cta_label} →`}</Text>
              </View>
            ) : null}
          </View>
        ) : null}
      </TouchableOpacity>
    </View>
  );

  return (
    <View
      style={dynamicStyles.container}
      onLayout={(e) => {
        const next = e.nativeEvent.layout.width;
        if (next > 0 && Math.abs(next - pageWidth) > 0.5) setPageWidth(next);
      }}
    >
      {multiple ? (
        <ScrollView
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          onMomentumScrollEnd={onMomentumEnd}
        >
          {banners.map(renderBanner)}
        </ScrollView>
      ) : (
        renderBanner(banners[0])
      )}
      {multiple ? (
        <View style={dynamicStyles.dots}>
          {banners.map((banner, i) => (
            <View
              key={banner.key}
              style={[
                dynamicStyles.dot,
                i === activeIndex ? [dynamicStyles.dotActive, { backgroundColor: accent }] : dynamicStyles.dotIdle,
              ]}
            />
          ))}
        </View>
      ) : null}
    </View>
  );
}

export default function BannerSliderManual({ section }: Partial<DynamicProps> = {}) {
  return section ? <DynamicBannerSlider section={section} /> : <LegacyBannerSliderManual />;
}

const dynamicStyles = StyleSheet.create({
  container: { marginTop: 12 },
  page: { paddingHorizontal: HOME_PAGE_MARGIN },
  // No tinted wrapper behind the artwork (Figma): the image itself fills the rounded frame.
  banner: { width: '100%', borderRadius: 18, overflow: 'hidden', backgroundColor: 'transparent' },
  copy: { position: 'absolute', left: 16, top: 14, bottom: 14, width: '58%', justifyContent: 'center' },
  copyTitle: { fontSize: 19, fontWeight: '800', color: '#1E1B4B' },
  copySubtitle: { fontSize: 12.5, color: '#374151', marginTop: 4 },
  copyCta: { alignSelf: 'flex-start', marginTop: 10, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 7 },
  copyCtaText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  dots: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', marginTop: 10, gap: 5 },
  dot: { height: 6, borderRadius: 3 },
  dotIdle: { width: 6, backgroundColor: '#D0D5DD' },
  dotActive: { width: 18 },
});

const { width: SCREEN_WIDTH } = Dimensions.get('window');

// Figma: one full-width banner per page (16 dp margins), dots below.
const CARD_WIDTH = SCREEN_WIDTH - HOME_PAGE_MARGIN * 2;
const SPACING = HOME_PAGE_MARGIN;
const SNAP_OFFSET = CARD_WIDTH + SPACING;
const LEGACY_BANNER_MIN = 120;
// Full-width slides follow the artwork's own proportions (no letterbox, no crop) up to this height.
const LEGACY_BANNER_MAX = 230;

function LegacyBannerSliderManual() {
  const navigation = useNavigation<NavigationProp<HomeStackParamList>>();
  const { data: homeData, isLoading, error } = useServiceHome();
  const [activeIndex, setActiveIndex] = useState(0);
  const accent = useHomeAccent();

  // Extract home_banners section
  const banners = useMemo(() => {
    if (!homeData?.data || !Array.isArray(homeData.data)) return [];
    
    const bannerSection = homeData.data.find(
      (section) => section.section_key === 'home_banners'
    );
    
    return (bannerSection?.items || []) as BannerItem[];
  }, [homeData]);

  // Full-width slides: height follows the artwork's own proportions,
  // kept within 120-230 dp. When the clamp changes the shape, the artwork is
  // letterboxed instead of cropped so text baked into it stays readable.
  const firstUrl = banners[0]?.image_url;
  const [naturalRatio, setNaturalRatio] = useState<number | null>(null);
  useEffect(() => {
    let active = true;
    if (firstUrl) {
      Image.getSize(firstUrl, (w, h) => { if (active && w > 0 && h > 0) setNaturalRatio(w / h); }, () => undefined);
    }
    return () => { active = false; };
  }, [firstUrl]);
  const naturalHeight = naturalRatio ? CARD_WIDTH / naturalRatio : LEGACY_BANNER_MAX;
  const slideHeight = Math.round(Math.min(Math.max(naturalHeight, LEGACY_BANNER_MIN), LEGACY_BANNER_MAX));
  const fitsExactly = naturalRatio != null && Math.abs(slideHeight - naturalHeight) < 2;

  const handleScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const xOffset = e.nativeEvent.contentOffset.x;
    const index = Math.round(xOffset / SNAP_OFFSET);
    if (index !== activeIndex) {
      setActiveIndex(index);
    }
  };

  const handleBannerPress = (banner: BannerItem) => {
    const { redirect_type, redirect_id, redirect_url } = banner;

    if (redirect_type === 'service' && redirect_id) {
      navigation.navigate('ServiceDescription', {
        serviceId: redirect_id,
        title: banner.title,
      });
    } else if (redirect_type === 'category' && redirect_id) {
      navigation.navigate('Government_Document_Screen', {
        categoryId: redirect_id,
        title: banner.title || undefined,
      });
    } else if (redirect_type === 'bundle' && redirect_id) {
      navigation.navigate('PackScreen', {
        bundleId: redirect_id,
        title: banner.title,
      });
    } else if (redirect_type === 'url' && redirect_url) {
      // Handle external URL if needed (e.g., WebView navigation)
      __DEV__ && console.log('Opening URL:', redirect_url);
    }
  };

  // Handle loading state
  if (isLoading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="small" color="#7045DB" />
      </View>
    );
  }

  // Handle error state
  if (error) {
    console.error('BannerSlider Error:', error);
    return null;
  }

  // Handle empty state
  if (!banners || banners.length === 0) {
    return null;
  }

  return (
    <View style={styles.container}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        decelerationRate="fast"
        snapToInterval={SNAP_OFFSET}
        snapToAlignment="start"
        contentContainerStyle={styles.scrollContent}
        onScroll={handleScroll}
        scrollEventThrottle={16}
      >
        {banners.map((banner) => (
          <TouchableOpacity
            key={banner.banner_id}
            style={[styles.slide, { height: slideHeight }]}
            activeOpacity={0.85}
            onPress={() => handleBannerPress(banner)}
            accessibilityRole="button"
            accessibilityLabel={banner.title || 'Service banner'}
          >
            <Image
              source={{ uri: banner.image_url }}
              style={styles.bannerImage}
              resizeMode={fitsExactly ? 'cover' : 'contain'}
            />
          </TouchableOpacity>
        ))}
      </ScrollView>

      {/* DOT INDICATOR */}
      {banners.length > 1 && (
        <View style={styles.dots}>
          {banners.map((_, i) => (
            <View
              key={i}
              style={[
                styles.dot,
                activeIndex === i ? [styles.activeDot, { backgroundColor: accent }] : styles.inactiveDot,
              ]}
            />
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginTop: 12,
  },
  loadingContainer: {
    marginTop: 14,
    height: LEGACY_BANNER_MIN,
    justifyContent: 'center',
    alignItems: 'center',
  },
  scrollContent: {
    paddingHorizontal: HOME_PAGE_MARGIN,
  },
  slide: {
    width: CARD_WIDTH,
    marginRight: SPACING,
    borderRadius: 18,
    overflow: 'hidden',
  },
  bannerImage: {
    width: '100%',
    height: '100%',
  },
  dots: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 10,
    gap: 5,
  },
  dot: {
    height: 6,
    borderRadius: 3,
  },
  inactiveDot: {
    width: 6,
    backgroundColor: '#D0D5DD',
  },
  activeDot: {
    width: 18,
  },
});