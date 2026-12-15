import { useTranslation } from 'react-i18next';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  StatusBar,
  Platform,
  Animated,
  Image,
  RefreshControl,
  ListRenderItem,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import LinearGradient from '../common/ServiceGradient';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RouteProp } from '@react-navigation/native';
import type { HomeStackParamList } from '../../navigation/type';
import SkeletonBox from '../constant/SkeletonBox';
import { getSectionContent, type MFArticleDetails } from '../../api/MutualFundAPI';
import { useServicesTheme } from '../../utils/useServicesTheme';
import { RetryState } from './UIComponents';

// ─── Types ────────────────────────────────────────────────────────

interface Props {
  navigation: NativeStackNavigationProp<HomeStackParamList, 'FAQListing'>;
  route: RouteProp<HomeStackParamList, 'FAQListing'>;
}

// ─── Skeleton ─────────────────────────────────────────────────────

function SkeletonArticleCard({ pulse }: { pulse: Animated.Value }) {
  const servicesTheme = useServicesTheme();
  return (
    <View style={[styles.skeletonCard, { backgroundColor: servicesTheme.colors.surface }]}>
      <SkeletonBox pulse={pulse} width={88} height={100} borderRadius={14} />
      <View style={styles.skeletonContent}>
        <SkeletonBox pulse={pulse} width="90%" height={14} />
        <SkeletonBox pulse={pulse} width="75%" height={14} style={{ marginTop: 8 }} />
        <SkeletonBox pulse={pulse} width="95%" height={11} style={{ marginTop: 12 }} />
        <SkeletonBox pulse={pulse} width="80%" height={11} style={{ marginTop: 6 }} />
        <View style={styles.skeletonFooter}>
          <SkeletonBox pulse={pulse} width={60} height={24} borderRadius={12} />
          <SkeletonBox pulse={pulse} width={100} height={24} borderRadius={12} />
        </View>
      </View>
    </View>
  );
}

// ─── Article Card ─────────────────────────────────────────────────

const GRADIENTS: [string, string][] = [
  ['#3545A3', '#202B72'],
  ['#2D3B91', '#171F59'],
  ['#3545A3', '#202B72'],
  ['#171F59', '#080B26'],
];

const ArticleCard: React.FC<{
  item: MFArticleDetails;
  index: number;
  onPress: () => void;
}> = ({ item, index, onPress }) => {
  const servicesTheme = useServicesTheme();
  const grad = GRADIENTS[index % GRADIENTS.length];

  return (
    <TouchableOpacity style={[styles.articleCard, { backgroundColor: servicesTheme.colors.surface, shadowColor: servicesTheme.colors.shadow }]} activeOpacity={0.82} onPress={onPress}>
      {/* Thumbnail */}
      <View style={styles.thumbContainer}>
        <LinearGradient
          colors={grad}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.thumbGradient}
        />
        <Image
          source={{ uri: item.thumbnail }}
          style={styles.thumbImage}
          resizeMode="contain"
        />
      </View>

      {/* Content */}
      <View style={styles.articleContent}>
        <Text style={[styles.articleTitle, { color: servicesTheme.colors.primary }]} numberOfLines={2}>{item.title}</Text>
        <Text style={[styles.articleSnippet, { color: servicesTheme.colors.muted }]} numberOfLines={2}>
          {item.short_description}
        </Text>

        <View style={styles.articleFooter}>
          <TouchableOpacity activeOpacity={0.75} style={styles.readBtn} onPress={onPress}>
            <Text style={styles.readBtnText}>Read Article </Text>
            <Text style={styles.readBtnArrow}>›</Text>
          </TouchableOpacity>
        </View>
      </View>
    </TouchableOpacity>
  );
};

const ArticleSeparator = () => <View style={styles.separator} />;

// ─── Screen ───────────────────────────────────────────────────────

const FAQListingScreen: React.FC<Props> = ({ navigation, route }) => {
  const { t: translateUi } = useTranslation('common');
  const servicesTheme = useServicesTheme();
  const { bottom } = useSafeAreaInsets();
  const { categoryId, categoryTitle } = route.params;
  const sectionId = parseInt(categoryId, 10);

  const [articles, setArticles] = useState<MFArticleDetails[]>([]);
  const [sectionTitle, setSectionTitle] = useState(categoryTitle);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [failed, setFailed] = useState(false);
  const pulse = useRef(new Animated.Value(0)).current;

  const startPulse = useCallback(() => {
    pulse.setValue(0);
    Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0, duration: 700, useNativeDriver: true }),
      ]),
    ).start();
  }, [pulse]);

  const fetchArticles = useCallback(async () => {
    try {
      const content = await getSectionContent(sectionId);
      setSectionTitle(content.section.title ?? categoryTitle);
      setArticles(content.articles);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [sectionId, categoryTitle]);

  useEffect(() => {
    startPulse();
    fetchArticles().finally(() => {
      setLoading(false);
      pulse.stopAnimation();
    });
  }, [fetchArticles, pulse, startPulse]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await fetchArticles();
    setRefreshing(false);
  }, [fetchArticles]);

  const retry = useCallback(() => {
    setLoading(true);
    startPulse();
    fetchArticles().finally(() => {
      setLoading(false);
      pulse.stopAnimation();
    });
  }, [fetchArticles, pulse, startPulse]);

  const renderSkeleton = () => (
    <View style={styles.pad}>
      {[0, 1, 2, 3].map(i => (
        <SkeletonArticleCard key={i} pulse={pulse} />
      ))}
    </View>
  );

  const renderItem: ListRenderItem<MFArticleDetails> = ({ item, index }) => (
    <ArticleCard
      item={item}
      index={index}
      onPress={() =>
        navigation.navigate('ArticleDetails', {
          articleId: item.id,
          sectionId,
        })
      }
    />
  );

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: servicesTheme.colors.background }]} edges={['top']}>
      <StatusBar barStyle="light-content" backgroundColor="#080B26" />

      {/* ── Header ─────────────────────────────────────────── */}
      <LinearGradient
        colors={['#3545A3', '#080B26']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={styles.header}
      >
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          accessibilityRole="button"
          accessibilityLabel="Go back"
          style={styles.backBtn}
          activeOpacity={0.7}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Text style={styles.backIcon}>‹</Text>
        </TouchableOpacity>

        <View style={styles.headerTextBlock}>
          <Text style={styles.headerCategory}>{translateUi('common:mutualFund.faq')}</Text>
          <Text style={styles.headerTitle} numberOfLines={1}>{categoryTitle}</Text>
        </View>

        {articles.length > 0 && (
          <View style={styles.headerBadge}>
            <Text style={styles.headerBadgeNum}>{articles.length}</Text>
            <Text style={styles.headerBadgeLabel}>articles</Text>
          </View>
        )}
      </LinearGradient>

      {/* ── Content ────────────────────────────────────────── */}
      {loading ? (
        renderSkeleton()
      ) : failed && articles.length === 0 ? (
        <View style={styles.pad}>
          <RetryState
            message={translateUi('common:errors.network')}
            retryLabel={translateUi('common:actions.retry')}
            onRetry={retry}
          />
        </View>
      ) : (
        <FlatList
          data={articles}
          renderItem={renderItem}
          keyExtractor={item => item.id.toString()}
          contentContainerStyle={[styles.listContent, { paddingBottom: bottom + 24 }]}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              colors={[servicesTheme.colors.primary]}
              tintColor={servicesTheme.colors.primary}
            />
          }
          ListHeaderComponent={
            <View style={styles.listHeader}>
              <Text style={[styles.listHeaderTitle, { color: servicesTheme.colors.textStrong }]}>{sectionTitle}</Text>
              <Text style={[styles.listHeaderSub, { color: servicesTheme.colors.muted }]}>
                {articles.length > 0
                  ? `${articles.length} articles · Tap any to read`
                  : 'No articles available'}
              </Text>
            </View>
          }
          ItemSeparatorComponent={ArticleSeparator}
        />
      )}
    </SafeAreaView>
  );
};

export default FAQListingScreen;

// ─── Styles ───────────────────────────────────────────────────────

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#F7F8FA' },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 18,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    gap: 12,
    ...Platform.select({
      ios: {
        shadowColor: '#080B26',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.28,
        shadowRadius: 12,
      },
      android: { elevation: 8 },
    }),
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  backIcon: { fontSize: 26, color: '#fff', lineHeight: 30, marginTop: -2 },
  headerTextBlock: { flex: 1 },
  headerCategory: {
    fontSize: 10,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.7)',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    marginBottom: 2,
  },
  headerTitle: { fontSize: 17, fontWeight: '800', color: '#fff', letterSpacing: -0.2 },
  headerBadge: {
    backgroundColor: 'rgba(255,255,255,0.2)',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 6,
    alignItems: 'center',
    minWidth: 50,
  },
  headerBadgeNum: { fontSize: 18, fontWeight: '800', color: '#fff', lineHeight: 22 },
  headerBadgeLabel: { fontSize: 9, fontWeight: '600', color: 'rgba(255,255,255,0.8)' },

  listContent: { paddingHorizontal: 16 },
  separator: { height: 12 },
  listHeader: { paddingTop: 16, paddingBottom: 12 },
  listHeaderTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#1F2937',
    letterSpacing: -0.4,
  },
  listHeaderSub: { fontSize: 13, color: '#9CA3AF', marginTop: 4 },

  articleCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    overflow: 'hidden',
    ...Platform.select({
      ios: {
        shadowColor: '#080B26',
        shadowOffset: { width: 0, height: 3 },
        shadowOpacity: 0.09,
        shadowRadius: 10,
      },
      android: { elevation: 4 },
    }),
  },
  thumbContainer: {
    width: '100%',
    height: 132,
    position: 'relative',
    overflow: 'hidden',
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    backgroundColor: '#F1EEFF',
    padding: 6,
  },
  thumbGradient: { ...StyleSheet.absoluteFillObject, opacity: 0.5 },
  thumbImage: {
    width: '100%',
    height: '100%',
  },
  articleContent: { padding: 12 },
  articleTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#3545A3',
    lineHeight: 20,
  },
  articleSnippet: {
    fontSize: 12,
    color: '#6B7280',
    lineHeight: 17,
    marginTop: 6,
    flexShrink: 1,
  },
  articleFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    marginTop: 8,
  },
  readBtn: { flexDirection: 'row', alignItems: 'center', minHeight: 32 },
  readBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#171F59',
    textDecorationLine: 'underline',
  },
  readBtnArrow: { fontSize: 15, color: '#171F59', fontWeight: '700', marginTop: -1 },

  pad: { padding: 16, paddingTop: 20 },
  skeletonCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    flexDirection: 'row',
    padding: 14,
    marginBottom: 14,
    gap: 12,
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 8,
      },
      android: { elevation: 2 },
    }),
  },
  skeletonContent: { flex: 1, justifyContent: 'center' },
  skeletonFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 16,
  },
});
