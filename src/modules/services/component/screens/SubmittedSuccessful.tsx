import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView } from 'react-native';
import { useRoute } from '@react-navigation/native';
import type { RouteProp } from '@react-navigation/native';
import type { HomeStackParamList } from '../../navigation/type';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import Successfully from '../constant/Successfully';
import ScreenHeader from '../constant/navbar/ScreenHeaderColor';
import { returnToModuleHome } from '../../../common/order/returnToModuleHome';
import { useServicesTheme } from '../../utils/useServicesTheme';

type SubmittedSuccessfulRoute = RouteProp<HomeStackParamList, 'SubmittedSuccessful'>;

const DEFAULT_REDIRECT_DELAY_MS = 3000;
// A finished form is never reopened by back (arrow or iOS swipe); back goes to what came before it.
const COMPLETED_FORM_ROUTES = ['PackEnquiryForm', 'DocumentUpload', 'BookingDetails', 'ServiceCheckoutScreen'];
const AFTER_FORM_FALLBACK = ['ServiceDescription', 'PackScreen', 'Home'];

function SubmittedSuccessful({ navigation }: any) {
  const route = useRoute<SubmittedSuccessfulRoute>();
  const servicesTheme = useServicesTheme();

  const statusText = route.params?.statusText ?? 'Enquiry Confirmed';
  const title = route.params?.title ?? 'Enquiry Submitted Successfully';
  const description =
    route.params?.description ?? 'Our team will review the details and get back to you shortly.';
  // Only a real server reference is shown; never a placeholder.
  const enquiryId = route.params?.enquiryId || undefined;
  const referenceLabel = route.params?.referenceLabel;
  const redirectToHome = route.params?.redirectToHome ?? false;
  const redirectDelayMs = route.params?.redirectDelayMs ?? DEFAULT_REDIRECT_DELAY_MS;
  // Service order flow (documents submitted): order details card and next actions.
  const parentOrderId = route.params?.parentOrderId;
  const documentStatus = route.params?.documentStatus ?? 'Under Review';
  const { colors } = servicesTheme;

  const trackBooking = () => {
    if (!parentOrderId) return;
    navigation.reset({
      index: 1,
      routes: [{ name: 'Home' }, { name: 'ServiceOrderDetail', params: { parent_order_id: parentOrderId } }],
    });
  };
  const backToHome = () => returnToModuleHome(navigation);

  const [secondsLeft, setSecondsLeft] = useState(Math.ceil(redirectDelayMs / 1000));

  useEffect(() => {
    if (!redirectToHome) return;

    const tick = setInterval(() => {
      setSecondsLeft((prev) => Math.max(prev - 1, 0));
    }, 1000);

    const redirect = setTimeout(() => {
      returnToModuleHome(navigation);
    }, redirectDelayMs);

    return () => {
      clearInterval(tick);
      clearTimeout(redirect);
    };
  }, [redirectToHome, redirectDelayMs, navigation]);

  return (
    <View style={{ flex: 1, backgroundColor: servicesTheme.colors.background }}>
      <ScreenHeader
        title={statusText}
        fallbackRouteNames={AFTER_FORM_FALLBACK}
        blockedPreviousRouteNames={COMPLETED_FORM_ROUTES}
      />

      <ScrollView style={styles.body} contentContainerStyle={styles.bodyContent} bounces={false}>
        <View style={parentOrderId ? styles.heroOrder : styles.hero}>
        <Successfully
          statusText={statusText}
          title={title}
          description={description}
          // Order flow: the reference moves into the details card below.
          enquiryId={parentOrderId ? undefined : enquiryId}
          referenceLabel={referenceLabel}
        />
        </View>

        {parentOrderId ? (
          <View style={styles.orderSection}>
            <View style={[styles.detailsCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <Text style={[styles.detailLabel, { color: colors.muted }]}>{referenceLabel || 'Booking ID'}</Text>
              <Text style={[styles.detailRef, { color: colors.textStrong }]} selectable>{enquiryId || parentOrderId}</Text>
              <View style={[styles.detailDivider, { backgroundColor: colors.divider }]} />
              <View style={styles.detailRow}>
                <Text style={[styles.detailLabel, { color: colors.muted }]}>Document Status</Text>
                <Text style={styles.statusValue}>{documentStatus}</Text>
              </View>
            </View>

            <TouchableOpacity
              style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
              onPress={trackBooking}
              accessibilityRole="button"
              accessibilityLabel="Track Booking"
            >
              <MaterialIcons name="assignment" size={19} color="#FFFFFF" />
              <Text style={styles.primaryText}>Track Booking</Text>
              <MaterialIcons name="arrow-forward" size={17} color="#FFFFFF" />
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.secondaryBtn, { borderColor: colors.primary }]}
              onPress={backToHome}
              accessibilityRole="button"
              accessibilityLabel="Back to Home"
            >
              <MaterialIcons name="home" size={19} color={colors.primary} />
              <Text style={[styles.secondaryText, { color: colors.primary }]}>Back to Home</Text>
            </TouchableOpacity>
          </View>
        ) : null}

        {redirectToHome && (
          <Text style={[styles.redirectText, { color: servicesTheme.colors.muted }]}>
            Redirecting to home in {secondsLeft}s…
          </Text>
        )}
        {/* APP RATING CARD */}
        <View style={[styles.wrapper, { backgroundColor: servicesTheme.isDark ? '#181811' : '#FFFADF' }]}>
          <View style={styles.iconWrap}>
            <MaterialIcons name="star" size={28} color="#FACC15" />
          </View>

          <View style={styles.textWrap}>
            <Text style={[styles.title, { color: servicesTheme.colors.textStrong }]}>
              Are you loving your experience with our app so far?
            </Text>
            <Text style={[styles.link, { color: servicesTheme.colors.primary }]}>Give us a rating</Text>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { flex: 1 },
  bodyContent: { flexGrow: 1 },
  hero: { flexGrow: 1 },
  // Room for the seal, title and text above the order card on smaller phones.
  heroOrder: { flexGrow: 1, minHeight: 460 },
  orderSection: { paddingHorizontal: 16, gap: 10, marginBottom: 14 },
  detailsCard: { borderWidth: 1, borderRadius: 14, padding: 14 },
  detailLabel: { fontSize: 13, fontWeight: '500' },
  detailRef: { fontSize: 17, fontWeight: '800', marginTop: 4, letterSpacing: 0.3 },
  detailDivider: { height: StyleSheet.hairlineWidth, marginVertical: 12 },
  detailRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  statusValue: { fontSize: 13.5, fontWeight: '700', color: '#B45309' },
  primaryBtn: { minHeight: 50, borderRadius: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  primaryText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  secondaryBtn: { minHeight: 50, borderRadius: 12, borderWidth: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  secondaryText: { fontSize: 16, fontWeight: '600' },
  redirectText: {
    textAlign: 'center',
    fontSize: 13,
    color: '#6B7280',
    fontWeight: '500',
    marginTop: -8,
    marginBottom: 8,
  },
  wrapper: {
    marginHorizontal: 16,
    marginBottom: 40, 
    backgroundColor: '#FFFADF',
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
  },
  iconWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#FFE88A',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  textWrap: {
    flex: 1,
  },
  title: {
    fontSize: 13,
    color: '#1F2937',
    fontWeight: '500',
    lineHeight: 18,
  },
  link: {
    marginTop: 4,
    fontSize: 13,
    color: '#7C3AED',
    fontWeight: '600',
  },
});

export default SubmittedSuccessful;
