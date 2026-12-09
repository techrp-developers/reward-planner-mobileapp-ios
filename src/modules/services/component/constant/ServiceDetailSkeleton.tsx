import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';

import ScreenHeader from './navbar/ScreenHeaderColor';
import SkeletonBox from './SkeletonBox';
import { useServicesTheme } from '../../utils/useServicesTheme';
import { SERVICE_RADIUS, SERVICE_SPACE, useCategoryTheme } from '../../theme/serviceTheme';

/**
 * Placeholder for Service Details while it loads. Mirrors the real layout
 * (header, compact hero, variant cards, summary panel, sections) so nothing
 * jumps when the data arrives.
 */
export default function ServiceDetailSkeleton() {
  const navigation = useNavigation<any>();
  const { colors, isDark } = useServicesTheme();
  const theme = useCategoryTheme();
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

  const border = isDark ? colors.border : theme.border;

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]} accessibilityLabel="Loading service details">
      <ScreenHeader title="Service Details" onBackPress={() => navigation.goBack()} compact />

      <View style={styles.scroll}>
        {/* Hero */}
        <View style={[styles.hero, { backgroundColor: theme.background, borderColor: border }]}>
          <View style={styles.heroCopy}>
            <SkeletonBox pulse={pulse} width="80%" height={18} />
            <SkeletonBox pulse={pulse} width="95%" height={12} style={styles.mt8} />
            <SkeletonBox pulse={pulse} width="70%" height={12} style={styles.mt6} />
            <SkeletonBox pulse={pulse} width={110} height={20} borderRadius={10} style={styles.mt10} />
          </View>
          <SkeletonBox pulse={pulse} width={96} height={96} borderRadius={18} />
        </View>

        {/* Variants */}
        <View style={styles.section}>
          <SkeletonBox pulse={pulse} width="45%" height={16} />
          <View style={styles.variantRow}>
            {[1, 2, 3].map(i => (
              <View key={i} style={[styles.variantCard, { borderColor: border }]}>
                <SkeletonBox pulse={pulse} width={16} height={16} borderRadius={8} />
                <SkeletonBox pulse={pulse} width="85%" height={12} style={styles.mt8} />
                <SkeletonBox pulse={pulse} width="50%" height={14} style={styles.mt6} />
              </View>
            ))}
          </View>
        </View>

        {/* Summary panel */}
        <View style={[styles.panel, { backgroundColor: theme.highlight, borderColor: border }]}>
          <SkeletonBox pulse={pulse} width="35%" height={22} />
          <SkeletonBox pulse={pulse} width="90%" height={12} style={styles.mt10} />
          <SkeletonBox pulse={pulse} width="75%" height={12} style={styles.mt6} />
        </View>

        {/* Sections */}
        {[1, 2].map(i => (
          <View key={i} style={[styles.panel, { backgroundColor: colors.surface, borderColor: border }]}>
            <SkeletonBox pulse={pulse} width="40%" height={15} />
            {[1, 2, 3].map(j => (
              <View key={j} style={styles.featureRow}>
                <SkeletonBox pulse={pulse} width={18} height={18} borderRadius={9} />
                <SkeletonBox pulse={pulse} width="78%" height={12} style={styles.ml10} />
              </View>
            ))}
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { flex: 1, overflow: 'hidden' },
  hero: {
    marginHorizontal: SERVICE_SPACE.page,
    marginTop: 8,
    borderRadius: SERVICE_RADIUS.card,
    borderWidth: 1,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  heroCopy: { flex: 1 },
  section: { marginHorizontal: SERVICE_SPACE.page, marginTop: 14 },
  variantRow: { flexDirection: 'row', gap: 8, marginTop: 8 },
  variantCard: { flex: 1, borderWidth: 1, borderRadius: SERVICE_RADIUS.small, padding: 8 },
  panel: {
    marginHorizontal: SERVICE_SPACE.page,
    marginTop: 10,
    borderRadius: SERVICE_RADIUS.card,
    borderWidth: 1,
    padding: 12,
  },
  featureRow: { flexDirection: 'row', alignItems: 'center', marginTop: 10 },
  mt6: { marginTop: 6 },
  mt8: { marginTop: 8 },
  mt10: { marginTop: 10 },
  ml10: { marginLeft: 10 },
});
