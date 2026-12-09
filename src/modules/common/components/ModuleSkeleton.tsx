import React from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';

export type ModuleSkeletonVariant = 'categories' | 'services' | 'service';

type Props = {
  variant?: ModuleSkeletonVariant;
  height?: number;
  style?: ViewStyle;
};

export default function ModuleSkeleton({ variant = 'services', height, style }: Props) {
  const isCategories = variant === 'categories';
  return (
    <View style={[styles.container, height ? { height } : null, style]}>
      {isCategories ? (
        <View style={styles.categoryRow}>
          {[0, 1, 2, 3].map((item) => <View key={item} style={styles.categoryTile} />)}
        </View>
      ) : (
        <>
          <View style={styles.title} />
          <View style={styles.cardRow}>
            {[0, 1, 2].map((item) => <View key={item} style={styles.card} />)}
          </View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { width: '100%', paddingHorizontal: 16, paddingVertical: 12 },
  categoryRow: { flexDirection: 'row', justifyContent: 'space-between' },
  categoryTile: { width: 68, height: 68, borderRadius: 14, backgroundColor: '#ECEFF3' },
  title: { width: 140, height: 18, borderRadius: 6, backgroundColor: '#ECEFF3', marginBottom: 12 },
  cardRow: { flexDirection: 'row', gap: 10 },
  card: { flex: 1, height: 150, borderRadius: 12, backgroundColor: '#ECEFF3' },
});
