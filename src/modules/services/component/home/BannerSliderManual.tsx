import React, { useEffect, useState, useMemo } from 'react';
import {
  View,
  ScrollView,
  Platform,
  StyleSheet,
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

const BANNER_GAP = 12;

function bannerLayout(width: number, ratio: number, count: number) {
  const peek = Platform.OS === 'ios' && count > 1;
  const available = Math.max(width - HOME_PAGE_MARGIN * 2, 1);
  const cardWidth = peek ? Math.floor((width - HOME_PAGE_MARGIN - BANNER_GAP) / 1.5) : available;
  const naturalHeight = Math.round(cardWidth / ratio);
  const height = peek ? naturalHeight : Math.min(180, naturalHeight);
  const frame = { width: peek ? cardWidth : Math.min(available, Math.round(height * ratio)), height };

  // The last card stops at the right margin, so its scroll distance is shorter.
  const stride = cardWidth + BANNER_GAP;
  const end = count * stride - BANNER_GAP - available;
  const offsets = peek ? Array.from({ length: count }, (_, i) => Math.min(i * stride, end)) : undefined;
  function indexAt(x: number, interval: number) {
    if (!offsets) return Math.max(0, Math.min(count - 1, Math.round(x / interval)));
    const next = offsets.findIndex((offset, i) => i > 0 && x < (offsets[i - 1] + offset) / 2);
    return next < 0 ? count - 1 : next - 1;
  }
  return { frame, cardWidth, offsets, indexAt };
}

type DynamicProps = { section: SectionOf<'banner_carousel'> };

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
  const { frame, offsets, indexAt } = bannerLayout(
    pageWidth, naturalRatio ?? section.aspect_ratio ?? BANNER_FALLBACK_RATIO, banners.length,
  );
  const multiple = banners.length > 1;

  const updatePage = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    setActiveIndex(indexAt(e.nativeEvent.contentOffset.x, pageWidth));
  };

  const renderBanner = (banner: HomeBannerItem) => (
    <View key={banner.key} style={offsets ? { width: frame.width } : [dynamicStyles.page, { width: pageWidth }]}>
      <TouchableOpacity
        activeOpacity={0.9}
        disabled={!banner.navigation}
        onPress={() => openDestination(banner.navigation, banner.title)}
        style={[dynamicStyles.banner, banner.text_in_artwork ? frame : { minHeight: frame.height }]}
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
                <Text style={dynamicStyles.copyCtaText}>{`${banner.cta_label} →`}</Text>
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
          pagingEnabled={!offsets}
          snapToOffsets={offsets}
          decelerationRate={offsets ? 'fast' : 'normal'}
          contentContainerStyle={offsets ? styles.preview : undefined}
          onScroll={offsets ? updatePage : undefined}
          scrollEventThrottle={16}
          showsHorizontalScrollIndicator={false}
          onMomentumScrollEnd={updatePage}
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
  container: { marginTop: 8 },
  page: { paddingHorizontal: HOME_PAGE_MARGIN, alignItems: 'center' },
  // No tinted wrapper behind the artwork (Figma): the image itself fills the rounded frame.
  banner: { width: '100%', justifyContent: 'center', borderRadius: 16, overflow: 'hidden', backgroundColor: 'transparent' },
  copy: { marginHorizontal: 12, marginVertical: 12, width: '58%' },
  copyTitle: { fontSize: 16, fontWeight: '700', color: '#1E1B4B' },
  copySubtitle: { fontSize: 12.5, color: '#374151', marginTop: 4 },
  copyCta: { alignSelf: 'flex-start', marginTop: 8, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 7 },
  copyCtaText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  dots: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', marginTop: 8, gap: 5 },
  dot: { height: 6, borderRadius: 3 },
  dotIdle: { width: 6, backgroundColor: '#D0D5DD' },
  dotActive: { width: 18 },
});

function LegacyBannerSliderManual() {
  const { width } = useWindowDimensions();
  const snapOffset = width - HOME_PAGE_MARGIN;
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

  const firstUrl = banners[0]?.image_url;
  const [naturalRatio, setNaturalRatio] = useState<number | null>(null);
  useEffect(() => {
    let active = true;
    if (firstUrl) {
      Image.getSize(firstUrl, (w, h) => { if (active && w > 0 && h > 0) setNaturalRatio(w / h); }, () => undefined);
    }
    return () => { active = false; };
  }, [firstUrl]);
  const { frame, cardWidth, offsets, indexAt } = bannerLayout(
    width, naturalRatio ?? BANNER_FALLBACK_RATIO, banners.length,
  );

  const handleScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const xOffset = e.nativeEvent.contentOffset.x;
    const index = indexAt(xOffset, snapOffset);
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
        snapToInterval={offsets ? undefined : snapOffset}
        snapToOffsets={offsets}
        snapToAlignment="start"
        contentContainerStyle={offsets ? styles.preview : styles.scrollContent}
        onScroll={handleScroll}
        scrollEventThrottle={16}
      >
        {banners.map((banner) => (
          <TouchableOpacity
            key={banner.banner_id}
            style={[styles.slide, { width: cardWidth }]}
            activeOpacity={0.85}
            onPress={() => handleBannerPress(banner)}
            accessibilityRole="button"
            accessibilityLabel={banner.title || 'Service banner'}
          >
            <Image
              source={{ uri: banner.image_url }}
              style={[styles.bannerImage, frame]}
              resizeMode="contain"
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
    marginTop: 8,
  },
  loadingContainer: {
    marginTop: 14,
    height: 160,
    justifyContent: 'center',
    alignItems: 'center',
  },
  preview: { gap: BANNER_GAP, paddingHorizontal: HOME_PAGE_MARGIN },
  scrollContent: {
    gap: HOME_PAGE_MARGIN,
    paddingHorizontal: HOME_PAGE_MARGIN,
  },
  slide: {
    alignItems: 'center',
  },
  bannerImage: {
    borderRadius: 16,
  },
  dots: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 8,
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