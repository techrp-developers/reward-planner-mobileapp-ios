import React from 'react';
import { View, ScrollView, StyleSheet, StatusBar } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { useServicesTheme } from '../../utils/useServicesTheme';
import ScreenHeader from '../constant/navbar/ScreenHeaderColor';

interface Props {
  title: string;
  subtitle: string;
  icon: string;
  /** Kept for callers; ScreenHeader handles back itself. */
  navigation?: unknown;
  children: React.ReactNode;
}

// ScreenHeader owns the top inset; the content reserves the home indicator.
const HEADER_SAFE_EDGES = ['left', 'right'] as const;

export const CalculatorScreen: React.FC<Props> = ({ title, subtitle, icon, children }) => {
  const servicesTheme = useServicesTheme();
  const { bottom } = useSafeAreaInsets();

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: servicesTheme.colors.background }]} edges={HEADER_SAFE_EDGES}>
      <StatusBar barStyle={servicesTheme.isDark ? 'light-content' : 'dark-content'} />
      <ScreenHeader
        title={title}
        subtitle={subtitle}
        rightAction={
          <View style={[styles.iconChip, { backgroundColor: servicesTheme.colors.iconBg }]}>
            <MaterialCommunityIcons name={icon} size={20} color={servicesTheme.colors.primary} />
          </View>
        }
      />
      <ScrollView
        style={[styles.scroll, { backgroundColor: servicesTheme.colors.background }]}
        contentContainerStyle={[styles.content, { paddingBottom: bottom + 24 }]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {children}
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safe: { flex: 1 },
  iconChip: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scroll: { flex: 1 },
  content: {
    padding: 16,
    gap: 12,
  },
});
