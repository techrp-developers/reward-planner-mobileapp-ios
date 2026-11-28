import { visualColors } from './tokens';
import React from 'react';
import { ActivityIndicator, Image, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import type { HomeStackParamList } from '../navigation/type';
import { getCustomerEnquiry, getExternalServicesError } from './api';
import { EnquiryStatus, formatEnquiryDate } from './MyEnquiriesScreen';
import { CARE, Page, styles as common } from './shared';

type Props = NativeStackScreenProps<HomeStackParamList, 'ExternalEnquiryDetail'>;

function answerValue(value: unknown): string {
  if (Array.isArray(value)) return value.map(String).join(', ');
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  return String(value ?? '');
}

export default function ExternalEnquiryDetailScreen({ navigation, route }: Props) {
  const query = useQuery({
    queryKey: ['external-services', 'enquiry', route.params.enquiryId],
    queryFn: () => getCustomerEnquiry(route.params.enquiryId),
    retry: false,
  });
  const error = query.error ? getExternalServicesError(query.error) : undefined;
  const notFound = error?.status === 404;

  return (
    <Page title="Enquiry details" back={() => navigation.goBack()}>
      <ScrollView contentContainerStyle={[common.body, styles.content]}>
        {query.isLoading ? (
          <View style={styles.center}><ActivityIndicator color={visualColors.c8A6A1C} /><Text style={common.muted}>Loading enquiry details…</Text></View>
        ) : query.isError ? (
          <View style={styles.empty}>
            <MaterialCommunityIcons name={notFound ? 'clipboard-alert-outline' : 'wifi-alert'} size={34} color={CARE.muted} />
            <Text style={styles.emptyTitle}>{notFound ? 'We couldn’t find this enquiry' : 'We couldn’t load this enquiry'}</Text>
            <Text style={common.muted}>{notFound ? 'It may have been removed or is no longer available.' : 'Check your connection and try again.'}</Text>
            {!notFound && (
              <TouchableOpacity accessibilityRole="button" onPress={() => query.refetch()} style={styles.retry}>
                <Text style={styles.retryText}>Try again</Text>
              </TouchableOpacity>
            )}
          </View>
        ) : query.data ? (
          <>
            <View style={styles.referenceCard}>
              <Text style={styles.kicker}>ENQUIRY REFERENCE</Text>
              <Text style={styles.reference}>{query.data.enquiryNo}</Text>
              <Text style={common.muted}>{formatEnquiryDate(query.data.createdAt)}</Text>
              <View style={styles.statusRow}><EnquiryStatus status={query.data.status} statusLabel={query.data.statusLabel} /></View>
            </View>
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Enquiry progress</Text>
              <View style={styles.timelineRow}><View style={styles.timelineDot} /><Text style={common.text}>Enquiry received</Text></View>
              <View style={styles.timelineLine} />
              <View style={styles.timelineRow}><View style={styles.timelineDotOutline} /><Text style={common.muted}>Current status: {query.data.statusLabel || query.data.status.replace(/_/g, ' ')}</Text></View>
            </View>
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Contact details</Text>
              <Text style={styles.detailLine}>{query.data.customerName}</Text>
              <Text style={common.muted}>{query.data.customerMobile}</Text>
              <Text style={common.muted}>{query.data.cityArea}, {query.data.pincode}</Text>
              <Text style={common.muted}>Pickup: {query.data.pickupRequired ? 'Requested' : 'Not requested'}</Text>
              {!!query.data.customerNotes && <Text style={styles.notes}>{query.data.customerNotes}</Text>}
            </View>
            <Text style={[common.title, styles.title]}>Items in this enquiry</Text>
            {query.data.items.map((item, index) => (
              <View key={item.id || `${item.itemName}-${index}`} style={styles.item}>
                <View style={styles.itemHeading}>
                  <MaterialCommunityIcons name="shimmer" size={20} color={visualColors.c766020} />
                  <View style={styles.itemCopy}>
                    <Text style={styles.itemName}>{item.itemName}</Text>
                    <Text style={common.muted}>{item.categoryName} · Qty {item.quantity}</Text>
                  </View>
                </View>
                {Object.entries(item.answers || {}).map(([key, answer]) => {
                  const label = answer.valueLabels?.length
                    ? answer.valueLabels.join(', ')
                    : answerValue(answer.value);
                  return label ? <Text key={key} style={styles.answer}>{answer.label}: {label}</Text> : null;
                })}
                {!!item.notes && <Text style={styles.answer}>Notes: {item.notes}</Text>}
                {!!item.photos?.length && (
                  <View style={styles.photos}>
                    {item.photos.map((photo, photoIndex) => (
                      <Image
                        key={`${photo.url}-${photoIndex}`}
                        source={{ uri: photo.url }}
                        accessibilityLabel={`Enquiry item photo ${photoIndex + 1}`}
                        style={styles.photo}
                      />
                    ))}
                  </View>
                )}
              </View>
            ))}
          </>
        ) : null}
      </ScrollView>
    </Page>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: 20 },
  center: { minHeight: 220, justifyContent: 'center', alignItems: 'center', gap: 12 },
  empty: { minHeight: 240, justifyContent: 'center', alignItems: 'center', gap: 10, padding: 20, backgroundColor: CARE.surfaceSoft, borderRadius: 18 },
  emptyTitle: { color: CARE.text, fontSize: 18, fontWeight: '700', textAlign: 'center' },
  retry: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 12 },
  retryText: { color: CARE.text, fontWeight: '700' },
  referenceCard: { padding: 20, borderRadius: 20, backgroundColor: CARE.accentSoft },
  kicker: { color: visualColors.c766020, letterSpacing: 0.9, fontSize: 11, fontWeight: '700', marginBottom: 8 },
  reference: { color: CARE.text, fontSize: 21, fontWeight: '700', marginBottom: 6 },
  statusRow: { alignSelf: 'flex-start', marginTop: 14 },
  section: { padding: 16, marginTop: 16, borderRadius: 18, backgroundColor: CARE.surfaceSoft, gap: 6 },
  sectionTitle: { color: CARE.text, fontSize: 16, fontWeight: '700', marginBottom: 3 },
  detailLine: { color: CARE.text, fontSize: 15, fontWeight: '600' },
  notes: { color: CARE.text, fontSize: 14, lineHeight: 20, marginTop: 5 },
  title: { marginTop: 24 },
  item: { padding: 16, marginBottom: 12, borderRadius: 18, backgroundColor: CARE.surfaceSoft, gap: 8 },
  timelineRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 28 },
  timelineDot: { width: 12, height: 12, borderRadius: 6, backgroundColor: CARE.accent },
  timelineDotOutline: { width: 12, height: 12, borderRadius: 6, borderWidth: 2, borderColor: CARE.border },
  timelineLine: { width: 2, height: 18, marginLeft: 5, backgroundColor: CARE.border },
  itemHeading: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 12 },
  itemCopy: { flex: 1 },
  itemName: { color: CARE.text, fontSize: 15, fontWeight: '600', marginBottom: 2 },
  answer: { color: CARE.muted, fontSize: 14, lineHeight: 20, marginLeft: 32 },
  photos: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginLeft: 32 },
  photo: { width: 76, height: 76, borderRadius: 12, backgroundColor: CARE.surfaceSoft },
});
