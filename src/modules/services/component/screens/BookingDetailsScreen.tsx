import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  ActivityIndicator,
  BackHandler,
  Image,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useFocusEffect, useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';

import ScreenHeader from '../constant/navbar/ScreenHeaderColor';
import BookingProgress from '../booking/BookingProgress';
import ServiceBottomBar from '../common/ServiceBottomBar';
import KeyboardAwareForm, { type KeyboardAwareFormHandle } from '../common/KeyboardAwareForm';
import ServiceCardPressable from '../common/ServiceCardPressable';
import DynamicBookingForm from '../booking/DynamicBookingForm';
import ApplicantSection, { type SelfFallback } from '../booking/ApplicantSection';
import { useStickyBottomCTA } from '../../../../bottombar/hooks/useStickyBottomCTA';
import { useAuth } from '../../../common/auth/context/AuthContext';
import type { HomeStackParamList } from '../../navigation/type';
import {
  createBookingDetails,
  getBookingDetails,
  getBookingForm,
  getBookingSummary,
  ServiceApiError,
  updateBookingDetails,
} from '../../api/ServiceBookingAPI';
import { getBundleDetail } from '../../api/BundleAPI';
import type {
  ApplicantType,
  BookingAnswer,
  BookingAnswers,
  BookingDraft,
  BookingFormResponse,
  BookingStatus,
  SaveBookingDetailsBody,
} from '../../types/ServiceBookingTypes';
import {
  bookingLoadState,
  validBookingRoute,
  pruneHiddenAnswers,
  validateAnswers,
  validateSomeoneElse,
  type SomeoneElseInput,
} from '../../utils/bookingForm';
import {
  forgetBookingRefValue,
  getBookingRef,
  setBookingRef,
  type BookingLineKey,
} from '../../utils/bookingSession';
import { useServicesTheme } from '../../utils/useServicesTheme';
import { useReducedMotion } from 'react-native-reanimated';
import ServiceCheckoutScreen, { type CheckoutPaymentCompletion } from './ServiceCheckoutScreen';
import DocumentUpload from '../cart/DocumentUpload';
import { fetchParentOrderDocuments } from '../../api/DocumentAPI';
import { nextActionFromDocuments } from '../../utils/nextActionFromDocuments';
import { getCachedService } from '../../utils/serviceCache';
import { ServiceThemeProvider, useCategoryDescriptor, useCategoryTheme, type CategoryDescriptor } from '../../theme/serviceTheme';
import { getServiceImageUrl } from '../../utils/serviceImage';
import { normalizeText } from '../../utils/serviceDetailsContent';

type RouteT = RouteProp<HomeStackParamList, 'BookingDetails'>;
type Nav = NativeStackNavigationProp<HomeStackParamList>;

/** One service to collect details for: a buy-now service, a cart line or a bundle item. */
export type BookingLine = {
  id: string;
  session: BookingLineKey;
  serviceId: number;
  variantId: number;
  serviceName: string;
  variantTitle: string | null;
  bookingRef: string | null;
  status: BookingStatus;
  applicantName: string | null;
};

const EMPTY_SOMEONE: SomeoneElseInput = { name: '', mobile: '', email: '', relationship: '' };
const EMPTY_SELF: SelfFallback = { name: '', mobile: '', email: '' };
/** Applicant errors in the order the fields appear on screen. */
const APPLICANT_ERROR_ORDER = ['applicant_type', 'applicant.name', 'applicant.mobile', 'applicant.email', 'applicant.relationship'];

export const bookingQueryKeys = {
  all: ['service-booking'] as const,
  lines: (userId: number | null | undefined, params: unknown) => ['service-booking', 'lines', userId ?? 0, params] as const,
  form: (userId: number | null | undefined, serviceId: number, variantId: number) =>
    ['service-booking', 'form', userId ?? 0, serviceId, variantId] as const,
  draft: (userId: number | null | undefined, ref: string | null) => ['service-booking', 'draft', userId ?? 0, ref ?? ''] as const,
};

const statusLabel: Record<BookingStatus, string> = { missing: 'Not started', invalid: 'Needs attention', complete: 'Completed' };

/** Builds the lines to collect details for, restoring saved references and statuses. */
async function loadLines(params: HomeStackParamList['BookingDetails'], userId: number | null | undefined): Promise<BookingLine[]> {
  if (params.mode === 'buy_now') {
    const session: BookingLineKey = { source: 'buy_now', serviceId: params.serviceId, variantId: params.variantId };
    const ref = getBookingRef(userId, session);
    let status: BookingStatus = 'missing';
    let applicantName: string | null = null;
    if (ref) {
      const summary = await getBookingSummary({ bookingRefs: [ref] }).catch(() => null);
      const item = summary?.items.find(entry => entry.booking_ref === ref);
      if (item) {
        status = item.status;
        applicantName = item.applicant?.name ?? null;
      }
    }
    return [{
      id: `bn-${params.serviceId}-${params.variantId}`,
      session,
      serviceId: params.serviceId,
      variantId: params.variantId,
      serviceName: params.title || 'Service',
      variantTitle: null,
      bookingRef: status === 'missing' ? null : ref,
      status,
      applicantName,
    }];
  }

  if (params.mode === 'cart') {
    // The server matches cart drafts by cart_item_id, so this survives app restarts.
    const summary = await getBookingSummary({ source: 'cart' });
    return summary.items
      .filter(item => item.cart_item_id)
      .map(item => {
        const session: BookingLineKey = { source: 'cart', cartItemId: Number(item.cart_item_id) };
        if (item.booking_ref) setBookingRef(userId, session, item.booking_ref);
        return {
          id: `ct-${item.cart_item_id}`,
          session,
          serviceId: item.service_id,
          variantId: item.variant_id,
          serviceName: item.service_name,
          variantTitle: null,
          bookingRef: item.booking_ref,
          status: item.status,
          applicantName: item.applicant?.name ?? null,
        };
      });
  }

  const detail = await getBundleDetail(params.bundleId);
  const selected = new Set(params.selectedItems.map(Number));
  const items = (detail?.items ?? []).filter(item => selected.has(Number(item.id)));
  if (!detail || items.length !== selected.size) {
    throw new ServiceApiError(0, null, 'The package has changed. Please select the services again.');
  }
  const lines: BookingLine[] = items.map(item => {
    const session: BookingLineKey = { source: 'bundle', bundleId: params.bundleId, bundleItemId: Number(item.id) };
    return {
      id: `bd-${params.bundleId}-${item.id}`,
      session,
      serviceId: Number(item.service_id),
      variantId: Number(item.variant_id),
      serviceName: item.service_name || item.title || 'Service',
      variantTitle: item.variant_name && item.variant_name !== 'Default' ? item.variant_name : null,
      bookingRef: getBookingRef(userId, session),
      status: 'missing' as BookingStatus,
      applicantName: null,
    };
  });
  const refs = lines.map(line => line.bookingRef).filter((ref): ref is string => Boolean(ref));
  if (refs.length) {
    const summary = await getBookingSummary({ bookingRefs: refs }).catch(() => null);
    for (const line of lines) {
      const item = summary?.items.find(entry => entry.booking_ref && entry.booking_ref === line.bookingRef);
      if (item) {
        line.status = item.status;
        line.applicantName = item.applicant?.name ?? null;
      } else {
        line.bookingRef = null; // expired or consumed
      }
    }
  }
  return lines;
}

/**
 * The booking journey on one screen: a fixed header and stepper, with only the
 * step content (Details → Review & Pay → Documents) changing underneath. Every
 * step uses the category's colours, so the journey looks like the service it
 * started from.
 */
export default function BookingDetailsScreen() {
  const route = useRoute<RouteT>();
  const params = route.params;
  const navigation = useNavigation<Nav>();
  const { colors } = useServicesTheme();
  if (!validBookingRoute(params)) {
    return (
      <View style={[styles.root, { backgroundColor: colors.background }]}>
        <ScreenHeader title="Booking Details" onBackPress={() => navigation.goBack()} />
        <View style={styles.center}>
          <Text style={[styles.centerText, { color: colors.muted }]}>Please go back and select a service again.</Text>
        </View>
      </View>
    );
  }
  return <BookingTheme params={params} />;
}

function BookingTheme({ params }: { params: HomeStackParamList['BookingDetails'] }) {
  const serviceId = params.mode === 'buy_now' ? params.serviceId : 0;
  const cached = serviceId ? getCachedService(serviceId)?.service : undefined;
  const known = useMemo<CategoryDescriptor>(() => {
    if (params.mode === 'bundle') return { key: 'bundles' };
    return cached?.category_name ? { name: cached.category_name } : undefined;
  }, [cached?.category_name, params.mode]);
  const category = useCategoryDescriptor(params.mode === 'buy_now' ? cached?.category_id : null, known);
  return (
    <ServiceThemeProvider category={category}>
      <BookingFlow />
    </ServiceThemeProvider>
  );
}

function BookingFlow() {
  const navigation = useNavigation<Nav>();
  const route = useRoute<RouteT>();
  const params = route.params;
  const { colors } = useServicesTheme();
  const { user, restoreSession } = useAuth();
  const userId = user?.userId ?? user?.user_id;
  const queryClient = useQueryClient();
  // One keyboard strategy: the form makes room for the keyboard and the sticky
  // button hides while it's open, so the button never adds the keyboard height too.
  const stickyCTA = useStickyBottomCTA({ keyboardAware: false, tabBarAware: false });
  const reducedMotion = useReducedMotion();
  const [activeStep, setActiveStep] = useState<1 | 2 | 3>(1);
  const [paidOrder, setPaidOrder] = useState<CheckoutPaymentCompletion | null>(null);
  const [paymentBusy, setPaymentBusy] = useState(false);
  const contentOpacity = useRef(new Animated.Value(1)).current;
  const contentTranslateX = useRef(new Animated.Value(0)).current;
  const stepTransitionInProgress = useRef(false);

  const linesQuery = useQuery({
    networkMode: 'always',
    refetchOnReconnect: query => query.state.status === 'error',
    queryKey: bookingQueryKeys.lines(userId, params),
    queryFn: () => loadLines(params, userId),
    enabled: Boolean(userId),
    retry: false,
    staleTime: 0,
    gcTime: 5 * 60 * 1000,
  });
  const [lines, setLines] = useState<BookingLine[]>([]);
  useEffect(() => {
    if (linesQuery.data) setLines(linesQuery.data);
  }, [linesQuery.data]);

  // Single line → open its form directly. Several → show the list first.
  const [editingId, setEditingId] = useState<string | null>(params.editLineId ?? null);
  const single = lines.length === 1;
  const editingLine = useMemo(
    () => (single ? lines[0] : lines.find(line => line.id === editingId)) ?? null,
    [editingId, lines, single],
  );

  const completed = lines.filter(line => line.status === 'complete').length;
  const allComplete = lines.length > 0 && completed === lines.length;

  // Whether this booking will ask for documents after payment, so the stepper shows
  // a Documents step only when one is coming. Read from forms already in the cache
  // (enabled: false: no extra requests) and, once Review & Pay has loaded, from the
  // checkout's own items, which win.
  const cachedForms = useQueries({
    queries: lines.map(line => ({
      queryKey: bookingQueryKeys.form(userId, line.serviceId, line.variantId),
      queryFn: () => getBookingForm(line.serviceId, line.variantId),
      enabled: false,
      staleTime: 60 * 1000,
    })),
  });
  const formsExpectDocuments = cachedForms.some(result => (result.data?.documents_preview?.length ?? 0) > 0);
  const [checkoutExpectsDocuments, setCheckoutExpectsDocuments] = useState<boolean | null>(null);
  const showDocumentsStep = activeStep === 3 || (checkoutExpectsDocuments ?? formsExpectDocuments);

  const changeStep = useCallback((nextStep: 1 | 2 | 3) => {
    if (nextStep === activeStep || stepTransitionInProgress.current) return;
    if (reducedMotion) {
      contentOpacity.setValue(1);
      contentTranslateX.setValue(0);
      setActiveStep(nextStep);
      return;
    }

    stepTransitionInProgress.current = true;
    const direction = nextStep > activeStep ? 1 : -1;
    Animated.parallel([
      Animated.timing(contentOpacity, { toValue: 0, duration: 100, useNativeDriver: true }),
      Animated.timing(contentTranslateX, { toValue: direction > 0 ? -16 : 16, duration: 100, useNativeDriver: true }),
    ]).start(({ finished }) => {
      if (!finished) {
        stepTransitionInProgress.current = false;
        return;
      }

      setActiveStep(nextStep);
      contentOpacity.setValue(0);
      contentTranslateX.setValue(direction > 0 ? 16 : -16);
      Animated.parallel([
        Animated.timing(contentOpacity, { toValue: 1, duration: 120, useNativeDriver: true }),
        Animated.timing(contentTranslateX, { toValue: 0, duration: 120, useNativeDriver: true }),
      ]).start(() => {
        stepTransitionInProgress.current = false;
      });
    });
  }, [activeStep, contentOpacity, contentTranslateX, reducedMotion]);

  const goToReview = useCallback(() => {
    changeStep(2);
  }, [changeStep]);

  const checkoutParams = useMemo<HomeStackParamList['ServiceCheckoutScreen']>(() => {
    const refs = lines.map(line => line.bookingRef).filter((ref): ref is string => Boolean(ref));
    if (params.mode === 'buy_now') {
      return {
        mode: 'buy_now',
        service_id: params.serviceId,
        variant_id: params.variantId,
        booking_ref: refs[0],
      };
    }
    if (params.mode === 'cart') return { mode: 'cart' };
    return {
      mode: 'buy_now',
      bundle_id: params.bundleId,
      selected_items: params.selectedItems,
      booking_refs: refs,
    };
  }, [lines, params]);

  const returnToPaidOrder = useCallback(() => {
    if (!paidOrder?.parent_order_id) {
      navigation.goBack();
      return;
    }
    navigation.reset({
      index: 1,
      routes: [
        { name: 'Home' },
        { name: 'ServiceOrderDetail', params: { parent_order_id: paidOrder.parent_order_id } },
      ],
    });
  }, [navigation, paidOrder?.parent_order_id]);

  const onPaymentComplete = useCallback(async (result: CheckoutPaymentCompletion) => {
    let requiresDocuments = result.next_action === 'upload_documents'
      || Number(result.documents_required ?? 0) > 0;
    let successResult = result;

    if (!requiresDocuments && !result.next_action) {
      try {
        const response = await fetchParentOrderDocuments(result.parent_order_id);
        const nextAction = nextActionFromDocuments(response.data);
        requiresDocuments = nextAction === 'upload_documents';
        successResult = { ...result, next_action: nextAction };
      } catch (error) {
        console.error('Unable to check required documents after payment:', error);
      }
    }

    if (requiresDocuments) {
      setPaidOrder(result);
      changeStep(3);
      return;
    }

    navigation.reset({
      index: 1,
      routes: [{ name: 'Home' }, { name: 'BookingSuccess', params: successResult }],
    });
  }, [changeStep, navigation]);

  const linesRef = useRef(lines);
  linesRef.current = lines;

  const onLineSaved = useCallback((lineId: string, draft: BookingDraft) => {
    const next = linesRef.current.map(line => (line.id === lineId
      ? { ...line, bookingRef: draft.booking_ref, status: draft.status, applicantName: draft.applicant?.name ?? null }
      : line));
    setLines(next);
    queryClient.invalidateQueries({ queryKey: ['service-checkout'] }).catch(() => undefined);
    if (draft.status !== 'complete') return;
    const nextOpen = next.find(line => line.status !== 'complete');
    if (nextOpen) {
      if (next.length > 1) setEditingId(nextOpen.id);
      return;
    }
    goToReview();
  }, [goToReview, queryClient]);

  // Android back from a line's form returns to the list instead of leaving the journey.
  useFocusEffect(useCallback(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (activeStep === 2) {
        if (!paymentBusy) changeStep(1);
        return true;
      }
      if (activeStep === 3) {
        returnToPaidOrder();
        return true;
      }
      if (!single && editingId) {
        setEditingId(null);
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [activeStep, changeStep, editingId, paymentBusy, returnToPaidOrder, single]));

  const onBack = () => {
    if (activeStep === 2) {
      if (!paymentBusy) changeStep(1);
      return;
    }
    if (activeStep === 3) {
      returnToPaidOrder();
      return;
    }
    if (!single && editingId) setEditingId(null);
    else navigation.goBack();
  };

  const header = (
    <>
      <ScreenHeader title="Booking Details" onBackPress={onBack} compact />
      <BookingProgress
        step={activeStep}
        showDocuments={showDocumentsStep}
        canNavigateToStep={target => target === 1
          ? activeStep === 2 && !paymentBusy
          : target === 2 && activeStep === 1 && allComplete && !editingLine}
        onStepPress={target => {
          if (target === 1 && activeStep === 2 && !paymentBusy) changeStep(1);
          if (target === 2 && activeStep === 1 && allComplete && !editingLine) goToReview();
        }}
      />
    </>
  );

  const loadState = bookingLoadState(userId, linesQuery.isLoading, linesQuery.isError, lines.length);
  if (loadState === 'loading') {
    return (
      <View style={[styles.root, { backgroundColor: colors.background }]}>
        {header}
        <ActivityIndicator style={styles.loader} color={colors.primary} />
      </View>
    );
  }

  if (!userId || loadState !== 'ready') {
    const message = linesQuery.error instanceof ServiceApiError ? linesQuery.error.message : null;
    return (
      <View style={[styles.root, { backgroundColor: colors.background }]}>
        {header}
        <View style={styles.center}>
          <Text style={[styles.centerText, { color: colors.muted }]}>
            {!userId ? 'Sign in again to load your booking.' : linesQuery.isError
              ? message || "We couldn't load your booking. Check your connection and try again."
              : 'There are no services to book here.'}
          </Text>
          {!userId || linesQuery.isError ? (
            <TouchableOpacity style={[styles.retry, { backgroundColor: colors.primary }]} onPress={() => userId ? linesQuery.refetch() : restoreSession()}>
              <Text style={styles.retryText}>Retry</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </View>
    );
  }

  const detailsContent = editingLine ? (
    <>
      {!single ? (
        <Text style={[styles.counter, { color: colors.muted }]}>
          Service {lines.findIndex(line => line.id === editingLine.id) + 1} of {lines.length}
        </Text>
      ) : null}
      <BookingLineEditor
        key={editingLine.id}
        line={editingLine}
        params={params}
        userId={userId}
        stickyCTA={stickyCTA}
        onSaved={draft => onLineSaved(editingLine.id, draft)}
        onEnquiryOnly={() => navigation.navigate('ServiceDescription', { serviceId: editingLine.serviceId })}
      />
    </>
  ) : (
    <>
      <KeyboardAwareForm contentContainerStyle={styles.content} footerInset={stickyCTA.ctaHeight + 12}>
        <Text style={[styles.overviewTitle, { color: colors.text }]}>
          {completed} of {lines.length} services ready
        </Text>
        <Text style={[styles.overviewSub, { color: colors.muted }]}>
          Add applicant and service details for each booking.
        </Text>
        {lines.map(line => {
          const tone = line.status === 'complete' ? colors.success : line.status === 'invalid' ? '#D97706' : colors.subtle;
          return (
            <ServiceCardPressable
              key={line.id}
              onPress={() => setEditingId(line.id)}
              style={[styles.lineCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
              accessibilityLabel={`${line.serviceName}, ${statusLabel[line.status]}`}
            >
              <View style={styles.lineBody}>
                <Text style={[styles.lineTitle, { color: colors.text }]} numberOfLines={2}>{line.serviceName}</Text>
                {line.variantTitle ? <Text style={[styles.lineSub, { color: colors.muted }]}>{line.variantTitle}</Text> : null}
                {line.applicantName ? (
                  <Text style={[styles.lineSub, { color: colors.muted }]}>For {line.applicantName}</Text>
                ) : null}
                <View style={styles.statusRow}>
                  <MaterialIcons
                    name={line.status === 'complete' ? 'check-circle' : line.status === 'invalid' ? 'error-outline' : 'radio-button-unchecked'}
                    size={16}
                    color={tone}
                  />
                  <Text style={[styles.statusText, { color: tone }]}>{statusLabel[line.status]}</Text>
                </View>
              </View>
              <View style={styles.lineTrailing}>
                <Text style={[styles.lineAction, { color: colors.primaryDark }]}>
                  {line.status === 'missing' ? 'Add Details' : 'Edit Details'}
                </Text>
                <MaterialIcons name="chevron-right" size={18} color={colors.primaryDark} />
              </View>
            </ServiceCardPressable>
          );
        })}
      </KeyboardAwareForm>
      <ServiceBottomBar
        price={null}
        label={allComplete ? 'Continue to Review & Pay' : `Complete ${lines.length - completed} more`}
        disabled={!allComplete}
        onPress={goToReview}
        bottomOffset={stickyCTA.bottomOffset}
        onLayout={stickyCTA.onCtaLayout}
      />
    </>
  );

  const goToDetails = (lineId?: string) => {
    if (lineId) setEditingId(lineId);
    changeStep(1);
  };

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      {header}
      <View style={styles.stepContent}>
        <Animated.View
          pointerEvents={activeStep === 1 ? 'auto' : 'none'}
          accessibilityElementsHidden={activeStep !== 1}
          importantForAccessibility={activeStep === 1 ? 'auto' : 'no-hide-descendants'}
          style={[
            styles.stepPanel,
            activeStep !== 1 && styles.hiddenStepPanel,
            activeStep === 1 && { opacity: contentOpacity, transform: [{ translateX: contentTranslateX }] },
          ]}
        >
          {detailsContent}
        </Animated.View>
        <Animated.View
          pointerEvents={activeStep === 2 ? 'auto' : 'none'}
          accessibilityElementsHidden={activeStep !== 2}
          importantForAccessibility={activeStep === 2 ? 'auto' : 'no-hide-descendants'}
          style={[
            styles.stepPanel,
            activeStep !== 2 && styles.hiddenStepPanel,
            activeStep === 2 && { opacity: contentOpacity, transform: [{ translateX: contentTranslateX }] },
          ]}
        >
          <ServiceCheckoutScreen
            embedded
            active={activeStep === 2}
            routeParams={checkoutParams}
            onEditDetails={goToDetails}
            onPaymentComplete={onPaymentComplete}
            onPaymentBusyChange={setPaymentBusy}
            onDocumentsExpectedChange={setCheckoutExpectsDocuments}
          />
        </Animated.View>
        {paidOrder ? (
          <Animated.View
            pointerEvents={activeStep === 3 ? 'auto' : 'none'}
            accessibilityElementsHidden={activeStep !== 3}
            importantForAccessibility={activeStep === 3 ? 'auto' : 'no-hide-descendants'}
            style={[
              styles.stepPanel,
              activeStep !== 3 && styles.hiddenStepPanel,
              activeStep === 3 && { opacity: contentOpacity, transform: [{ translateX: contentTranslateX }] },
            ]}
          >
            <DocumentUpload
              embedded
              routeParams={{
                order_id: paidOrder.order_id ?? 0,
                parent_order_id: paidOrder.parent_order_id,
              }}
            />
          </Animated.View>
        ) : null}
      </View>
    </View>
  );
}

type EditorProps = {
  line: BookingLine;
  params: HomeStackParamList['BookingDetails'];
  userId: number;
  stickyCTA: ReturnType<typeof useStickyBottomCTA>;
  onSaved: (draft: BookingDraft) => void;
  onEnquiryOnly: () => void;
};

/** Form for one line: applicant + the published fields for its variant. */
function BookingLineEditor({ line, params, userId, stickyCTA, onSaved, onEnquiryOnly }: EditorProps) {
  const { colors, isDark } = useServicesTheme();
  const theme = useCategoryTheme();
  // Same service image as Review & Pay (from the details cache when it's there).
  const cachedImage = getCachedService(line.serviceId)?.service?.service_image;
  const serviceImage = cachedImage ? getServiceImageUrl(cachedImage, 'small') : null;
  const [imageFailed, setImageFailed] = useState(false);
  const scrollRef = useRef<KeyboardAwareFormHandle>(null);
  const fieldY = useRef<Record<string, number>>({});
  const formY = useRef(0);
  const applicantY = useRef(0);
  const saving = useRef(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [initialBookingRef] = useState(line.bookingRef);

  const formQuery = useQuery({
    networkMode: 'always',
    refetchOnReconnect: query => query.state.status === 'error',
    queryKey: bookingQueryKeys.form(userId, line.serviceId, line.variantId),
    queryFn: () => getBookingForm(line.serviceId, line.variantId),
    staleTime: 60 * 1000,
    retry: (count, error) => !(error instanceof ServiceApiError && error.status >= 400 && error.status < 500) && count < 1,
  });
  const draftQuery = useQuery({
    networkMode: 'always',
    refetchOnReconnect: query => query.state.status === 'error',
    queryKey: bookingQueryKeys.draft(userId, initialBookingRef),
    queryFn: () => getBookingDetails(initialBookingRef as string),
    enabled: Boolean(initialBookingRef),
    staleTime: 0,
    retry: false,
  });

  const form = formQuery.data;
  const [applicantType, setApplicantType] = useState<ApplicantType>('self');
  const [someoneElse, setSomeoneElse] = useState<SomeoneElseInput>(EMPTY_SOMEONE);
  const [selfFallback, setSelfFallback] = useState<SelfFallback>(EMPTY_SELF);
  const [answers, setAnswers] = useState<BookingAnswers>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [ref, setRef] = useState<string | null>(line.bookingRef);
  const [hydrated, setHydrated] = useState(false);

  // Expired or foreign draft: start a fresh one with the current published form.
  useEffect(() => {
    if (draftQuery.isError) {
      if (line.bookingRef) forgetBookingRefValue(line.bookingRef);
      setRef(null);
      setNotice('Your saved details for this service expired. Please enter them again.');
    }
  }, [draftQuery.isError, line.bookingRef]);

  // Hydrate once: saved draft first, otherwise the server's prefill for this customer.
  useEffect(() => {
    if (hydrated || !form) return;
    if (line.bookingRef && draftQuery.isLoading) return;
    const draft = draftQuery.data;
    if (draft) {
      setApplicantType(draft.applicant?.applicant_type ?? 'self');
      if (draft.applicant?.applicant_type === 'someone_else') {
        setSomeoneElse({
          name: draft.applicant.name ?? '',
          mobile: draft.applicant.mobile ?? '',
          email: draft.applicant.email ?? '',
          relationship: draft.applicant.relationship ?? '',
        });
      }
      setAnswers({ ...form.prefill, ...draft.answers });
      setErrors(draft.status === 'invalid' ? draft.errors ?? {} : {});
    } else {
      setAnswers({ ...form.prefill });
    }
    setHydrated(true);
  }, [draftQuery.data, draftQuery.isLoading, form, hydrated, line.bookingRef]);

  const options = useMemo<ApplicantType[]>(() => {
    if (!form) return ['self'];
    const allowed = form.applicant.options.filter(option => option === 'self' || form.settings.allow_someone_else);
    return allowed.length ? allowed : ['self'];
  }, [form]);

  const onApplicantTypeChange = (type: ApplicantType) => {
    if (type === applicantType) return;
    // Never carry one person's details into another applicant's form.
    setSomeoneElse(EMPTY_SOMEONE);
    setSelfFallback(EMPTY_SELF);
    setErrors(current => Object.fromEntries(Object.entries(current).filter(([key]) => !key.startsWith('applicant'))));
    setApplicantType(type);
  };

  const onAnswerChange = useCallback((key: string, value: BookingAnswer) => {
    setAnswers(current => ({ ...current, [key]: value }));
    setErrors(current => {
      if (!current[key]) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
  }, []);

  // The first field with a problem is focused (keyboard fields) or scrolled to (choices).
  const scrollToFirstError = (nextErrors: Record<string, string>, f: BookingFormResponse) => {
    const keys = Object.keys(nextErrors);
    if (!keys.length) return;
    const formView = scrollRef.current;
    const applicantKey = APPLICANT_ERROR_ORDER.find(key => keys.includes(key)) ?? keys.find(key => key.startsWith('applicant'));
    if (applicantKey) {
      if (formView?.focusField(applicantKey)) return;
      formView?.scrollTo(applicantY.current - 12);
      return;
    }
    const first = f.fields.find(field => keys.includes(field.key));
    if (!first) return;
    if (formView?.focusField(first.key)) return;
    if (fieldY.current[first.key] !== undefined) formView?.scrollTo(formY.current + fieldY.current[first.key] - 12);
  };

  const buildBody = (f: BookingFormResponse): SaveBookingDetailsBody => {
    const base: SaveBookingDetailsBody = {
      source: line.session.source,
      service_id: line.serviceId,
      variant_id: line.variantId,
      applicant_type: applicantType,
      // Hidden fields never leave the device as active answers.
      answers: validateAnswers(f.fields, pruneHiddenAnswers(f.fields, answers)).answers,
    };
    if (line.session.source === 'cart') base.cart_item_id = line.session.cartItemId;
    if (line.session.source === 'bundle') {
      base.bundle_id = line.session.bundleId;
      base.bundle_item_id = line.session.bundleItemId;
    }
    if (applicantType === 'someone_else') {
      base.applicant = {
        name: someoneElse.name.trim(),
        mobile: someoneElse.mobile.trim(),
        relationship: someoneElse.relationship,
        ...(someoneElse.email.trim() ? { email: someoneElse.email.trim() } : {}),
      };
    } else if (selfFallback.name || selfFallback.mobile || selfFallback.email) {
      // Only fills what the account lacks; the server keeps profile values.
      base.applicant = {
        name: (form?.applicant.self.name || selfFallback.name).trim(),
        mobile: (form?.applicant.self.mobile || selfFallback.mobile).trim(),
        relationship: '',
        ...(selfFallback.email.trim() ? { email: selfFallback.email.trim() } : {}),
      };
    }
    return base;
  };

  const onSave = async () => {
    if (!form || saving.current) return;
    // Client check first (instant), then the server decides.
    const answerCheck = validateAnswers(form.fields, answers);
    const applicantErrors = applicantType === 'someone_else'
      ? validateSomeoneElse(someoneElse, form.applicant.relationships)
      : {
          ...(!form.applicant.self.name && selfFallback.name.trim().length < 2 ? { 'applicant.name': 'Enter your full name.' } : {}),
          ...(!form.applicant.self.mobile && !/^[6-9]\d{9}$/.test(selfFallback.mobile.replace(/[\s-]/g, '').replace(/^(\+91|91|0)(?=\d{10}$)/, ''))
            ? { 'applicant.mobile': 'Enter a valid 10-digit mobile number.' }
            : {}),
        };
    const clientErrors = { ...applicantErrors, ...answerCheck.errors };
    if (Object.keys(clientErrors).length) {
      setErrors(clientErrors);
      scrollToFirstError(clientErrors, form);
      return;
    }

    saving.current = true;
    setBusy(true);
    setNotice(null);
    try {
      const body = buildBody(form);
      let draft: BookingDraft;
      try {
        draft = ref ? await updateBookingDetails(ref, body) : await createBookingDetails(body);
      } catch (error) {
        // The draft expired between load and save: create a new one instead.
        if (ref && error instanceof ServiceApiError && error.status === 404) {
          forgetBookingRefValue(ref);
          draft = await createBookingDetails(body);
        } else {
          throw error;
        }
      }
      setRef(draft.booking_ref);
      setBookingRef(userId, line.session, draft.booking_ref);
      if (draft.status !== 'complete') {
        const serverErrors = draft.errors ?? {};
        setErrors(serverErrors);
        scrollToFirstError(serverErrors, form);
        setNotice(Object.keys(serverErrors).length ? 'Some details need attention.' : null);
      } else {
        setErrors({});
      }
      onSaved(draft);
    } catch (error) {
      const e = error instanceof ServiceApiError ? error : null;
      if (e?.code === 'SERVICE_ENQUIRY_ONLY') {
        setNotice('This service is now available by enquiry only.');
      } else if (e?.code === 'BOOKING_VARIANT_CHANGED') {
        setNotice('This service option changed. Review the details below and save again.');
        formQuery.refetch().catch(() => undefined);
      } else {
        setNotice(e?.message || "We couldn't save your details. Check your connection and try again.");
      }
    } finally {
      saving.current = false;
      setBusy(false);
    }
  };

  if (formQuery.isLoading || (line.bookingRef && draftQuery.isLoading && !draftQuery.isError) || (form && !hydrated)) {
    return <ActivityIndicator style={styles.loader} color={colors.primary} />;
  }

  if (formQuery.isError || !form) {
    const e = formQuery.error instanceof ServiceApiError ? formQuery.error : null;
    const enquiry = e?.code === 'SERVICE_ENQUIRY_ONLY';
    return (
      <View style={styles.center}>
        <Text style={[styles.centerText, { color: colors.muted }]}>
          {enquiry
            ? 'This service is available by enquiry only, so it cannot be booked and paid for here.'
            : e?.status === 404
              ? 'This service option is no longer available.'
              : "We couldn't load the booking form. Check your connection and try again."}
        </Text>
        <TouchableOpacity
          style={[styles.retry, { backgroundColor: colors.primary }]}
          onPress={() => (enquiry ? onEnquiryOnly() : formQuery.refetch())}
        >
          <Text style={styles.retryText}>{enquiry ? 'Send an Enquiry' : 'Retry'}</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const docs = form.documents_preview || [];
  const serviceName = form.service_name || line.serviceName;
  // "Property Tax Name Change" twice reads as a mistake: show the option only when it differs.
  const showVariant = Boolean(form.variant_title) && normalizeText(form.variant_title) !== normalizeText(serviceName);
  const docTag = (requirement: string) => requirement === 'mandatory'
    ? { label: 'Required', bg: theme.badgeBg, fg: theme.badgeText }
    : requirement === 'optional'
      ? { label: 'Optional', bg: isDark ? '#303038' : '#F3F4F6', fg: colors.muted }
      : { label: 'If applicable', bg: isDark ? '#3C2919' : '#FFF7E6', fg: isDark ? '#FDB875' : '#B45309' };
  const isLast = params.mode === 'buy_now';

  return (
    <>
      <KeyboardAwareForm
        ref={scrollRef}
        contentContainerStyle={styles.content}
        footerInset={stickyCTA.ctaHeight + 12}
      >
        <View style={[styles.serviceCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={[styles.serviceIcon, { backgroundColor: theme.iconBackground }]}>
            {serviceImage && !imageFailed ? (
              <Image source={{ uri: serviceImage }} style={styles.serviceImage} resizeMode="contain" onError={() => setImageFailed(true)} />
            ) : (
              <MaterialIcons name="description" size={20} color={theme.iconColor} />
            )}
          </View>
          <View style={styles.lineBody}>
            <Text style={[styles.serviceName, { color: colors.text }]}>{serviceName}</Text>
            {showVariant ? (
              <View style={[styles.variantBadge, { backgroundColor: theme.badgeBg }]}>
                <Text style={[styles.variant, { color: theme.badgeText }]} numberOfLines={1}>{form.variant_title}</Text>
              </View>
            ) : null}
          </View>
        </View>

        {notice ? (
          <View style={styles.notice}>
            <MaterialIcons name="info-outline" size={18} color="#92400E" />
            <Text style={styles.noticeText}>{notice}</Text>
          </View>
        ) : null}

        <ApplicantSection
          options={options}
          relationships={form.applicant.relationships}
          self={form.applicant.self}
          applicantType={applicantType}
          onApplicantTypeChange={onApplicantTypeChange}
          someoneElse={someoneElse}
          onSomeoneElseChange={setSomeoneElse}
          selfFallback={selfFallback}
          onSelfFallbackChange={setSelfFallback}
          errors={errors}
          disabled={busy}
          onLayout={event => { applicantY.current = event.nativeEvent.layout.y; }}
        />

        {form.fields.length ? (
          <View
            style={[styles.formCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
            onLayout={event => { formY.current = event.nativeEvent.layout.y; }}
          >
            <Text style={[styles.sectionTitle, { color: colors.text }]}>Service details</Text>
            <DynamicBookingForm
              fields={form.fields}
              answers={answers}
              errors={errors}
              onChange={onAnswerChange}
              onFieldLayout={(key, y) => { fieldY.current[key] = y; }}
              disabled={busy}
            />
          </View>
        ) : null}

        {docs.length ? (
          <View style={[styles.formCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>Documents after payment ({docs.length})</Text>
            <Text style={[styles.docsNote, { color: colors.muted }]}>
              Upload these after payment.
            </Text>
            {docs.map(doc => {
              const tag = docTag(doc.requirement);
              return (
                <View key={doc.document_key} style={styles.docRow}>
                  <MaterialIcons name="description" size={17} color={theme.iconColor} />
                  <Text style={[styles.docText, { color: colors.text }]}>{doc.document_name}</Text>
                  <View style={[styles.docTagPill, { backgroundColor: tag.bg }]}>
                    <Text style={[styles.docTag, { color: tag.fg }]}>{tag.label}</Text>
                  </View>
                </View>
              );
            })}
          </View>
        ) : null}
      </KeyboardAwareForm>

      <ServiceBottomBar
        price={null}
        label={isLast ? 'Save & Continue' : 'Save Details'}
        loading={busy}
        onPress={onSave}
        bottomOffset={stickyCTA.bottomOffset}
        onLayout={stickyCTA.onCtaLayout}
      />
    </>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  stepContent: { flex: 1, minHeight: 0 },
  stepPanel: { flex: 1, minHeight: 0 },
  hiddenStepPanel: { display: 'none' },
  loader: { marginTop: 48 },
  content: { paddingHorizontal: 14, paddingTop: 10, gap: 8 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32 },
  centerText: { fontSize: 14, textAlign: 'center', lineHeight: 20 },
  retry: { minHeight: 48, justifyContent: 'center', marginTop: 16, borderRadius: 12, paddingHorizontal: 24, paddingVertical: 12 },
  retryText: { color: '#FFFFFF', fontWeight: '700' },
  counter: { fontSize: 12.5, fontWeight: '600', paddingHorizontal: 16, paddingTop: 10 },
  serviceCard: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 12, borderWidth: 1, padding: 9 },
  serviceIcon: { width: 46, height: 46, borderRadius: 12, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  serviceImage: { width: '86%', height: '86%' },
  serviceName: { fontSize: 15, fontWeight: '700' },
  variantBadge: { alignSelf: 'flex-start', marginTop: 4, borderRadius: 6, paddingHorizontal: 7, paddingVertical: 2, maxWidth: '100%' },
  variant: { fontSize: 12, fontWeight: '700' },
  notice: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'flex-start',
    backgroundColor: '#FFFBEB',
    borderRadius: 12,
    padding: 12,
  },
  noticeText: { flex: 1, fontSize: 13, color: '#92400E', lineHeight: 18 },
  formCard: { borderRadius: 12, borderWidth: 1, padding: 11 },
  sectionTitle: { fontSize: 14, fontWeight: '700' },
  docsNote: { marginTop: 4, fontSize: 12.5 },
  docRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 },
  docText: { flex: 1, fontSize: 13.5, lineHeight: 18 },
  docTagPill: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  docTag: { fontSize: 11.5, fontWeight: '700' },
  overviewTitle: { fontSize: 15, fontWeight: '700' },
  overviewSub: { fontSize: 13, lineHeight: 18 },
  lineCard: { flexDirection: 'row', alignItems: 'center', borderRadius: 12, borderWidth: 1, padding: 10, gap: 8 },
  lineBody: { flex: 1 },
  lineTitle: { fontSize: 15, fontWeight: '700' },
  lineSub: { marginTop: 3, fontSize: 12.5 },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 },
  statusText: { fontSize: 12.5, fontWeight: '600' },
  lineTrailing: { flexDirection: 'row', alignItems: 'center', gap: 2, maxWidth: '42%' },
  lineAction: { fontSize: 12, fontWeight: '700', flexShrink: 1 },
});
