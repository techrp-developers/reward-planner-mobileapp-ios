import { visualColors } from './tokens';
import React from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import type { HomeStackParamList } from '../navigation/type';
import { getCustomerEnquiries, type CustomerEnquiry } from './api';
import { CARE, Page, styles as common } from './shared';
import { lightPalette, statusColorFor, elevation } from './tokens';

type Props = NativeStackScreenProps<HomeStackParamList, 'MyEnquiries'>;

export function friendlyStatus(status: string, statusLabel?: string) {
  if (statusLabel?.trim()) return statusLabel.trim();
  const normalized = status.trim().toUpperCase();
  const known: Record<string, string> = {
    NEW: 'Received',
    CONTACTED: 'Our team has contacted you',
    FOLLOW_UP: 'Follow-up scheduled',
    CLOSED: 'Closed',
    CANCELLED: 'Cancelled',
  };
  return known[normalized] || normalized.toLowerCase().replace(/_/g, ' ').replace(/\b\w/g, value => value.toUpperCase()) || 'Received';
}

export function formatEnquiryDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Date unavailable';
  return new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' }).format(date);
}

export function EnquiryStatus({ status, statusLabel }: { status: string; statusLabel?: string }) {
  const label = friendlyStatus(status, statusLabel);
  const colors = statusColorFor(status);
  return <View accessibilityLabel={`Status: ${label}`} style={[styles.status, { backgroundColor: colors.background }]}><View style={[styles.statusDot, { backgroundColor: colors.text }]} /><Text style={[styles.statusText, { color: colors.text }]}>{label}</Text></View>;
}

export default function MyEnquiriesScreen({ navigation }: Props) {
  const query = useQuery({
    queryKey: ['external-services', 'enquiries'],
    queryFn: getCustomerEnquiries,
    retry: false,
  });
  const renderEnquiry = (item: CustomerEnquiry) => (
    <TouchableOpacity
      key={item.id}
      accessibilityRole="button"
      accessibilityLabel={`Enquiry ${item.enquiryNo}, ${friendlyStatus(item.status, item.statusLabel)}`}
      onPress={() => navigation.navigate('ExternalEnquiryDetail', { enquiryId: item.id })}
      style={styles.card}
    >
      <View style={styles.cardTop}>
        <View style={styles.categoryIcon}><MaterialCommunityIcons name="bag-personal-outline" size={24} color={lightPalette.bag.icon} /></View>
        <View style={styles.reference}>
          <Text style={styles.categoryName}>{(item as CustomerEnquiry & { categoryNames?: string[] }).categoryNames?.join(', ') || 'Care request'}</Text>
          <Text style={styles.referenceLabel}>REFERENCE</Text>
          <Text style={styles.referenceValue}>{item.enquiryNo}</Text>
        </View>
        <MaterialCommunityIcons name="chevron-right" size={22} color={CARE.muted} />
      </View>
      <View style={styles.meta}>
        <Text style={common.muted}>{formatEnquiryDate(item.createdAt)}</Text>
        <EnquiryStatus status={item.status} statusLabel={item.statusLabel} />
      </View>
      {typeof item.itemCount === 'number' && <Text style={styles.itemCount}>{item.itemCount} item{item.itemCount === 1 ? '' : 's'}</Text>}
    </TouchableOpacity>
  );
  return (
    <Page title="My enquiries" back={() => navigation.goBack()}>
      <ScrollView contentContainerStyle={[common.body, styles.content]} refreshControl={<RefreshControl refreshing={query.isRefetching} onRefresh={() => query.refetch()} />}>
        <Text style={styles.intro}>Keep track of your care requests in one place.</Text>
        {query.isLoading ? (
          <View accessibilityLabel="Loading your enquiries">{[0, 1, 2].map(index => <View key={index} style={styles.skeleton}><View style={styles.skeletonIcon} /><View style={styles.skeletonLines}><View style={styles.skeletonLine} /><View style={styles.skeletonLineShort} /></View></View>)}</View>
        ) : query.isError ? (
          <View style={styles.empty}>
            <MaterialCommunityIcons name="wifi-alert" size={36} color={CARE.muted} />
            <Text style={styles.emptyTitle}>We couldn’t load your enquiries</Text>
            <Text style={common.muted}>Check your connection and try again.</Text>
            <TouchableOpacity accessibilityRole="button" onPress={() => query.refetch()} style={styles.retry}><Text style={styles.retryText}>Try again</Text></TouchableOpacity>
          </View>
        ) : query.data?.length ? (
          query.data.map(renderEnquiry)
        ) : (
          <View style={styles.empty}>
            <View style={styles.emptyIllustration}><View style={styles.emptyDisc} /><View style={styles.emptyPaper}><MaterialCommunityIcons name="clipboard-text-outline" size={38} color={visualColors.c7B6A3C} /></View></View>
            <Text style={styles.emptyTitle}>No enquiries yet</Text>
            <Text style={common.muted}>Your care requests and updates will appear here.</Text>
          </View>
        )}
      </ScrollView>
    </Page>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: 16 },
  skeleton: { flexDirection: 'row', gap: 12, padding: 16, borderRadius: 18, backgroundColor: CARE.surfaceSoft, marginBottom: 12 },
  skeletonIcon: { width: 48, height: 48, borderRadius: 14, backgroundColor: CARE.border },
  skeletonLines: { flex: 1, justifyContent: 'center', gap: 8 },
  skeletonLine: { height: 12, width: '70%', borderRadius: 6, backgroundColor: CARE.border },
  skeletonLineShort: { height: 10, width: '40%', borderRadius: 5, backgroundColor: CARE.border },
  intro: { color: CARE.muted, fontSize: 15, marginBottom: 16 },
  card: { ...elevation.card, padding: 16, borderRadius: 18, borderWidth: 1, borderColor: CARE.border, backgroundColor: visualColors.cFFFFFF, marginBottom: 12 },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  categoryIcon: { width: 48, height: 48, borderRadius: 14, backgroundColor: lightPalette.bag.background, alignItems: 'center', justifyContent: 'center' },
  categoryName: { color: CARE.text, fontSize: 15, fontWeight: '700' },
  statusDot: { width: 6, height: 6, borderRadius: 3 },
  reference: { flex: 1, gap: 4 },
  referenceLabel: { color: CARE.muted, fontSize: 10, letterSpacing: 0.9, fontWeight: '700' },
  referenceValue: { color: CARE.text, fontSize: 16, fontWeight: '700' },
  meta: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 12 },
  status: { minHeight: 28, borderRadius: 14, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', gap: 5, justifyContent: 'center', backgroundColor: CARE.accentSoft },
  statusText: { color: visualColors.c5D4915, fontSize: 12, fontWeight: '700' },
  itemCount: { color: CARE.muted, marginTop: 12, fontSize: 14 },
  center: { minHeight: 200, justifyContent: 'center', alignItems: 'center', gap: 12 },
  empty: { minHeight: 250, justifyContent: 'center', alignItems: 'center', padding: 24, gap: 12, backgroundColor: CARE.surfaceSoft, borderRadius: 18 },
  emptyIllustration: { width: 84, height: 84, alignItems: 'center', justifyContent: 'center' },
  emptyDisc: { position: 'absolute', width: 84, height: 84, borderRadius: 42, backgroundColor: CARE.accentSoft },
  emptyPaper: { width: 56, height: 56, borderRadius: 16, backgroundColor: CARE.surface, alignItems: 'center', justifyContent: 'center' },
  emptyTitle: { color: CARE.text, fontSize: 18, fontWeight: '700', textAlign: 'center' },
  retry: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 12 },
  retryText: { color: CARE.text, fontWeight: '700' },
});
