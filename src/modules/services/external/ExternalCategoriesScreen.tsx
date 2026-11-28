import { visualColors } from './tokens';
import React from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { useQuery } from '@tanstack/react-query';
import type { HomeStackParamList } from '../navigation/type';
import { CATEGORIES, SERVICE_TYPES } from './catalogue';
import { getProviderCategories, getProviderTypes, type CatalogueItem } from './api';
import CategoryArtwork from './CategoryArtwork';
import { CARE, Page, styles as common } from './shared';
import { lightPalette, elevation } from './tokens';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import Animated, { useAnimatedStyle, useSharedValue, withTiming, useReducedMotion } from 'react-native-reanimated';

type Props = NativeStackScreenProps<HomeStackParamList, 'ExternalCategories'>;

const STEPS = ['Choose', 'Tell us about it', 'Get a quote'];

const typesPosition = (code: string) => code === 'RESTORATION' ? 1 : 0;

export default function ExternalCategoriesScreen({ navigation, route }: Props) {
  const providerId = route.params.providerId || '';
  const providerName = route.params.providerName || 'United Shine';
  const [selectedCode, setSelectedCode] = React.useState('CLEANING');
  const [tabsWidth, setTabsWidth] = React.useState(0);
  const position = useSharedValue(0);
  const reducedMotion = useReducedMotion();
  React.useEffect(() => { const index = typesPosition(selectedCode); position.value = reducedMotion ? index : withTiming(index, { duration: 200 }); }, [position, reducedMotion, selectedCode]);
  const indicatorStyle = useAnimatedStyle(() => ({ width: tabsWidth / 2, transform: [{ translateX: position.value * tabsWidth / 2 }] }));
  const typesQuery = useQuery({
    queryKey: ['external-services', 'types', providerId],
    queryFn: () => getProviderTypes(providerId),
    enabled: !!providerId,
    retry: false,
  });
  const types = React.useMemo(
    () => providerId ? typesQuery.data || [] : SERVICE_TYPES,
    [providerId, typesQuery.data],
  );
  React.useEffect(() => {
    if (types.length && !types.some(type => type.code === selectedCode)) setSelectedCode(types[0].code);
  }, [selectedCode, types]);
  const selectedType = types.find(type => type.code === selectedCode);
  const categoriesQuery = useQuery({
    queryKey: ['external-services', 'categories', providerId, selectedType?.id],
    queryFn: () => getProviderCategories(providerId, String(selectedType?.id)),
    enabled: !!providerId && !!selectedType,
    retry: false,
  });
  const categories = providerId
    ? categoriesQuery.data || []
    : CATEGORIES[selectedCode] || [];
  const isLoading = providerId && (typesQuery.isLoading || (!!selectedType && categoriesQuery.isLoading));
  const hasError = providerId && (typesQuery.isError || categoriesQuery.isError);
  const retry = () => {
    if (typesQuery.isError) typesQuery.refetch();
    else categoriesQuery.refetch();
  };

  const openCategory = (category: CatalogueItem) => {
    if (!selectedType) return;
    navigation.navigate('ExternalEnquiry', {
      providerId,
      providerName,
      serviceType: selectedType,
      category,
    });
  };

  return (
    <Page title="Cleaning & Restoration" back={() => navigation.goBack()}>
      <ScrollView contentContainerStyle={[common.body, styles.content]} keyboardShouldPersistTaps="handled">
        <View style={styles.hero}>
          <View style={styles.heroCopy}>
            <Text style={styles.heroTitle}>Make well-loved things feel new again</Text>
            <Text style={styles.heroSubtitle}>Thoughtful care for the things you love.</Text>
          </View>
          <Svg width="92" height="92" viewBox="0 0 112 112" accessibilityElementsHidden>
            <Rect x="23" y="19" width="70" height="70" rx="23" fill={lightPalette.shoes.background} transform="rotate(18 58 54)" />
            <Circle cx="64" cy="54" r="27" fill={CARE.accent} />
            <Path d="M19 79 C32 51 69 37 97 50" fill="none" stroke={lightPalette.ink} strokeWidth="2" />
            <Path d="M76 10 L79 19 M69 15 L75 20 M84 17 L80 22" stroke={lightPalette.ink} strokeWidth="2" strokeLinecap="round" />
          </Svg>
        </View>
        <View style={styles.providerRow}>
          <Text style={common.muted}>Care by {providerName}</Text>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="View my enquiries" style={styles.myEnquiries} onPress={() => navigation.navigate('MyEnquiries')}>
            <MaterialCommunityIcons name="clipboard-text-outline" size={18} color={CARE.text} />
            <Text style={styles.myEnquiriesText}>My enquiries</Text>
          </TouchableOpacity>
        </View>
        {types.length > 0 && (
          <View accessibilityRole="tablist" style={styles.tabs} onLayout={event => setTabsWidth(event.nativeEvent.layout.width - 8)}>
            <Animated.View style={[styles.indicator, indicatorStyle]} />
            {types.map(type => {
              const isSelected = type.code === selectedCode;
              return (
                <TouchableOpacity
                  key={type.code}
                  accessibilityRole="tab"
                  accessibilityLabel={`${type.name} services`}
                  accessibilityState={{ selected: isSelected }}
                  onPress={() => setSelectedCode(type.code)}
                  style={styles.tab}
                >
                  <Text style={[styles.tabText, isSelected && styles.tabTextSelected]}>{type.name}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        )}
        <Text style={styles.sectionTitle}>What would you like us to care for?</Text>
        {isLoading ? (
          <View style={styles.grid}>
            {[0, 1, 2, 3].map(key => <View key={key} accessibilityLabel="Loading category" style={styles.skeletonCard}><View style={styles.skeletonIcon} /><View style={styles.skeletonLine} /><View style={styles.skeletonLineShort} /></View>)}
          </View>
        ) : hasError ? (
          <View style={styles.stateCard}>
            <Text style={common.text}>We couldn’t load the categories.</Text>
            <Text style={common.muted}>Check your connection and try again.</Text>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel="Retry loading categories" onPress={retry} style={styles.retry}><Text style={styles.retryText}>Try again</Text></TouchableOpacity>
          </View>
        ) : categories.length ? (
          <View style={styles.grid}>
            {categories.map(item => (
              <Pressable
                key={`${item.id}-${item.code}`}
                accessibilityRole="button"
                accessibilityLabel={`${item.name}${item.shortDescription ? `, ${item.shortDescription}` : ''}`}
                onPress={() => openCategory(item)}
                style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
              >
                <View style={styles.iconWell}>
                  <CategoryArtwork item={item} size={56} />
                </View>
                <Text style={styles.cardTitle}>{item.name}</Text>
                <Text style={styles.cardDescription}>{(CATEGORIES[selectedCode] || []).find(entry => entry.code === item.code)?.shortDescription || 'Care for your favourites.'}</Text>
                <MaterialCommunityIcons name="chevron-right" size={19} color={CARE.text} style={styles.cardArrow} />
              </Pressable>
            ))}
          </View>
        ) : (
          <View style={styles.stateCard}>
            <Text style={common.text}>No categories are available right now.</Text>
            <Text style={common.muted}>Please check back in a little while.</Text>
          </View>
        )}
        <Text style={styles.howTitle}>How it works</Text>
        <View style={styles.trustRow}>{STEPS.map((step, index) => <View key={step} style={styles.trustItem}><View style={styles.stepDot}><Text style={styles.stepNumber}>{index + 1}</Text></View><Text style={styles.trustText}>{step}</Text></View>)}</View>
        {isLoading && <ActivityIndicator accessibilityLabel="Loading services" color={visualColors.c8A6A1C} />}
      </ScrollView>
    </Page>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: 16, paddingBottom: 32 },
  hero: { minHeight: 120, backgroundColor: CARE.accentSoft, borderRadius: 20, padding: 20, flexDirection: 'row', alignItems: 'center', overflow: 'hidden', marginBottom: 16 },
  heroArt: { width: 88, height: 88, borderRadius: 26, backgroundColor: visualColors.cF8E8B9, alignItems: 'center', justifyContent: 'center', marginRight: 16, overflow: 'hidden' },
  heroCircle: { position: 'absolute', width: 72, height: 72, borderRadius: 36, borderWidth: 10, borderColor: visualColors.cE8D59D, right: -25, top: -22 },
  heroShape: { position: 'absolute', width: 42, height: 15, backgroundColor: visualColors.cF0D98F, borderRadius: 12, left: -12, bottom: 8, transform: [{ rotate: '-35deg' }] },
  heroCopy: { flex: 1 },
  eyebrow: { color: visualColors.c77652F, fontSize: 11, letterSpacing: 1.1, fontWeight: '700', marginBottom: 6 },
  heroSubtitle: { color: CARE.muted, fontSize: 13, lineHeight: 18, marginTop: 6 },
  indicator: { position: 'absolute', left: 4, top: 4, bottom: 4, borderRadius: 999, backgroundColor: CARE.accent },
  howTitle: { color: CARE.text, fontSize: 17, fontWeight: '700', marginTop: 16 },
  stepDot: { width: 26, height: 26, borderRadius: 13, backgroundColor: CARE.accentSoft, alignItems: 'center', justifyContent: 'center' },
  stepNumber: { color: CARE.text, fontWeight: '700', fontSize: 12 },
  heroTitle: { color: CARE.text, fontSize: 19, lineHeight: 25, fontWeight: '700' },
  providerRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  myEnquiries: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10 },
  myEnquiriesText: { color: CARE.text, fontWeight: '600', fontSize: 13 },
  tabs: { flexDirection: 'row', backgroundColor: CARE.surfaceSoft, borderRadius: 16, padding: 4, marginBottom: 24 },
  tab: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 13, paddingHorizontal: 12 },
  tabSelected: { backgroundColor: CARE.accent },
  tabText: { fontSize: 15, color: CARE.muted, fontWeight: '600' },
  tabTextSelected: { color: CARE.text },
  sectionTitle: { fontSize: 18, lineHeight: 24, fontWeight: '700', color: CARE.text, marginBottom: 16 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  card: { width: '48%', minHeight: 150, backgroundColor: visualColors.cFFFFFF, borderWidth: 1, borderColor: CARE.border, borderRadius: 18, padding: 14, marginBottom: 12, ...elevation.card },
  cardPressed: { transform: [{ scale: 0.98 }], opacity: 0.9 },
  iconWell: { width: 56, height: 56, borderRadius: 16, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  cardTitle: { color: CARE.text, fontSize: 16, lineHeight: 21, fontWeight: '700', marginBottom: 4, paddingRight: 12 },
  cardDescription: { color: CARE.muted, fontSize: 13, lineHeight: 18, paddingRight: 14 },
  cardArrow: { position: 'absolute', right: 10, bottom: 10 },
  skeletonCard: { width: '48%', height: 150, backgroundColor: visualColors.cF5F4F0, borderRadius: 18, padding: 14, marginBottom: 12 },
  skeletonIcon: { width: 56, height: 56, borderRadius: 16, backgroundColor: visualColors.cE8E6DF, marginBottom: 16 },
  skeletonLine: { height: 12, width: '80%', backgroundColor: visualColors.cE8E6DF, borderRadius: 6, marginBottom: 8 },
  skeletonLineShort: { height: 10, width: '60%', backgroundColor: visualColors.cE8E6DF, borderRadius: 6 },
  stateCard: { padding: 20, backgroundColor: CARE.surfaceSoft, borderRadius: 16, gap: 7 },
  retry: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center', paddingHorizontal: 12 },
  retryText: { color: CARE.text, fontWeight: '700' },
  trustRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', marginTop: 16, paddingVertical: 16, borderTopWidth: 1, borderBottomWidth: 1, borderColor: CARE.border },
  trustItem: { flex: 1, minHeight: 44, alignItems: 'center', gap: 6, marginVertical: 4 },
  trustText: { color: CARE.muted, fontSize: 12, flexShrink: 1, textAlign: 'center' },
});
