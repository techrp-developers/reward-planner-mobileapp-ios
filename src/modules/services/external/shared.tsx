import React from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ActivityIndicator, Pressable, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CARE, lightPalette } from './tokens';
export { CARE } from './tokens';

export function useExternalBottomPadding() {
  const insets = useSafeAreaInsets();
  return Math.max(insets.bottom, 0) + 24;
}

export function Page({
  title,
  back,
  children,
  progress,
  close = false,
}: {
  title: string;
  back: () => void;
  children: React.ReactNode;
  progress?: string;
  close?: boolean;
}) {
  return (
    <SafeAreaView edges={['top']} style={styles.page}>
      <View style={styles.header}>
        <TouchableOpacity
          onPress={back}
          accessibilityRole="button"
          accessibilityLabel="Go back"
          hitSlop={8}
          style={styles.back}
        >
          <MaterialIcons name={close ? "close" : "arrow-back"} size={22} color={CARE.text} />
        </TouchableOpacity>
        <View style={styles.headerText}>
          <Text style={styles.heading} accessibilityRole="header">{title}</Text>

        </View>
        <View style={styles.headerSpacer} />
      </View>
      {!!progress && <View accessibilityLabel={progress} accessibilityRole="progressbar" style={styles.progressTrack}>{[1, 2, 3].map(index => <View key={index} style={[styles.progressSegment, index <= Number(progress.match(/\d+/)?.[0] || 0) && styles.progressActive]} />)}</View>}
      {children}
    </SafeAreaView>
  );
}

export function PrimaryButton({
  label,
  onPress,
  disabled = false,
  loading = false,
  testID,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
  testID?: string;
}) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={loading ? `${label}, loading` : label}
      accessibilityState={{ disabled: disabled || loading, busy: loading }}
      disabled={disabled || loading}
      onPress={onPress}
      style={({ pressed }) => [styles.button, (disabled || loading) && styles.buttonDisabled, pressed && styles.buttonPressed]}
    >
      <View style={styles.buttonContent}>{loading && <ActivityIndicator color={lightPalette.canvas} />}<Text style={styles.buttonText}>{label}</Text></View>
    </Pressable>
  );
}

export function ErrorBanner({ message }: { message: string }) {
  if (!message) return null;
  return (
    <View accessibilityRole="alert" style={styles.errorBanner}>
      <MaterialIcons name="error-outline" size={18} color={CARE.error} />
      <Text style={styles.errorBannerText}>{message}</Text>
    </View>
  );
}

export const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: CARE.surface },
  header: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    
  },
  back: { width: 40, height: 40, borderRadius: 20, backgroundColor: CARE.surfaceSoft, alignItems: 'center', justifyContent: 'center' },
  headerSpacer: { width: 40, height: 40 },
  headerText: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  heading: { fontSize: 17, fontWeight: '700', color: CARE.text, textAlign: 'center' },
  progressTrack: { flexDirection: 'row', gap: 4, paddingHorizontal: 20, paddingBottom: 8 },
  progressSegment: { flex: 1, height: 3, borderRadius: 2, backgroundColor: CARE.border },
  progressActive: { backgroundColor: CARE.accent },
  body: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 24 },
  title: { fontSize: 20, fontWeight: '700', color: CARE.text, marginBottom: 12 },
  label: { fontSize: 15, fontWeight: '600', color: CARE.text, marginBottom: 8, marginTop: 16 },
  text: { color: CARE.text, fontSize: 15, lineHeight: 22 },
  muted: { color: CARE.muted, fontSize: 14, lineHeight: 21 },
  input: {
    borderWidth: 0,
    borderColor: CARE.border,
    borderRadius: 14,
    minHeight: 52,
    paddingHorizontal: 16,
    color: CARE.text,
    backgroundColor: CARE.surfaceSoft,
    fontSize: 16,
  },
  error: { color: CARE.error, fontSize: 13, marginTop: 6 },
  button: {
    backgroundColor: lightPalette.ink,
    borderRadius: 16,
    minHeight: 56,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  buttonDisabled: { backgroundColor: lightPalette.disabled },
  buttonPressed: { transform: [{ scale: 0.98 }], opacity: 0.9 },
  buttonContent: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  buttonText: { color: lightPalette.canvas, fontSize: 16, fontWeight: '700' },
  outline: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: CARE.border,
    borderRadius: 14,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: 12,
    backgroundColor: lightPalette.errorSurface,
    marginBottom: 12,
  },
  errorBannerText: { color: CARE.error, flex: 1, fontSize: 14, lineHeight: 19 },
});
