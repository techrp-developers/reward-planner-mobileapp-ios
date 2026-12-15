import appI18n from '../../../../i18n';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { useQuery, useQueryClient } from '@tanstack/react-query';

import ScreenHeader from '../constant/navbar/ScreenHeaderColor';
import ServiceBillCard from '../common/ServiceBillCard';
import ServiceCardPressable from '../common/ServiceCardPressable';
import { getServiceBillEarnCoins } from '../../utils/serviceBillRewards';
import ServiceBottomBar from '../common/ServiceBottomBar';
import CartCard from '../cart/CartCard';
import EmptyCart from '../../../ecommerce/components/cart/EmptyCart';
import SkeletonBox from '../constant/SkeletonBox';
import { getBuyNowPreview, getCheckoutPreview, placeBuyNowOrder, placeCartOrder, removeServiceCartItem } from '../../api/CartAPI';
import { buyNowBundle, getBuyNowBundlePreview } from '../../api/BundleAPI';
import { fetchAllAddress } from '../../../ecommerce/api/AddressApi';
import { useAuth } from '../../../common/auth/context/AuthContext';
import { useAlert } from '../../../ecommerce/components/alerts/useAlert';
import { addressesQueryKey } from '../../../ecommerce/navigation/navigationPerformance';
import { HomeStackParamList } from '../../navigation/type';
import { createServicePaymentOrder, verifyServicePayment, checkServicePaymentStatus, isServicePaymentVerified, settleZeroPayableOrder } from '../../api/ServicepaymentAPI';
import { SERVICE_CART_QUERY_KEY, SERVICE_CHECKOUT_QUERY_KEY } from '../../constant/queryKeys';
import RazorpayCheckout from "react-native-razorpay";
import { useStickyBottomCTA } from '../../../../bottombar/hooks/useStickyBottomCTA';
import { useServicesTheme } from '../../utils/useServicesTheme';
import BookingProgress from '../booking/BookingProgress';
import { formatInr } from '../../utils/formatInr';
import { relationshipLabel } from '../../utils/bookingForm';
import { forgetBookingRefValue } from '../../utils/bookingSession';
import type {
  BookingItemStatus,
  CheckoutBookingBlock,
  PaymentNextAction,
  TaxBreakdown,
  VerifyPaymentData,
} from '../../types/ServiceBookingTypes';

type RouteT = RouteProp<HomeStackParamList, 'ServiceCheckoutScreen'>;
type NavProps = NativeStackNavigationProp<HomeStackParamList>;

export type CheckoutPaymentCompletion = HomeStackParamList['BookingSuccess'];

type Props = {
  embedded?: boolean;
  active?: boolean;
  routeParams?: HomeStackParamList['ServiceCheckoutScreen'];
  onEditDetails?: (lineId?: string) => void;
  onPaymentComplete?: (result: CheckoutPaymentCompletion) => void;
  onPaymentBusyChange?: (busy: boolean) => void;
  /** Embedded flow: whether these services ask for documents after payment (from the bill's items). */
  onDocumentsExpectedChange?: (expected: boolean) => void;
};

const TEN_MINUTES = 10 * 60 * 1000;
const THIRTY_MINUTES = 30 * 60 * 1000;

import { getAppliedOffer } from '../../../common/order/appliedOffer';
import { parseCustomerPricing, parseCustomerRp, type CustomerRp } from '../../utils/customerPricing';
import type { ServicePricing } from '../../types/ServiceHomeTypes';

/**
 * The server's bill (preview summary.bill): regular price, promotion, RP coins and their value,
 * taxable value, GST, fees and the final payable, computed by the same functions Place Order
 * uses. The GST rate is shown only when every taxed line shares one rate; the tax breakdown
 * only when every line has a configured tax (tax_complete). Nothing is recalculated here.
 */
type PreviewBill = {
  regularPrice: number;
  promoDiscount: number;
  rpCoins: number | null;
  rpBenefit: number;
  rpBenefitText: string | null;
  taxBreakdown: TaxBreakdown | null;
  gstRate: string | null;
  /** Some lines have no configured GST rate (legacy/bundle prices are GST-inclusive). */
  taxIncomplete: boolean;
  finalPayable: number | null;
  feeNotices: string[];
};

const parseBill = (raw: any): PreviewBill | null => {
  const totals = raw?.totals;
  if (!raw || typeof raw !== 'object' || !totals || typeof totals !== 'object') return null;
  const num = (v: unknown) => (v === null || v === undefined || v === '' ? null : Number(v));
  const money = (v: unknown) => { const n = num(v); return n !== null && Number.isFinite(n) && n >= 0 ? n : 0; };
  const rates: unknown[] = Array.isArray(raw.gst_rates) ? raw.gst_rates : [];
  const complete = raw.tax_complete === true;
  const final = num(totals.final_payable);
  return {
    regularPrice: money(totals.regular_price),
    promoDiscount: money(totals.promo_discount),
    rpCoins: totals.rp_coins == null ? null : Math.floor(money(totals.rp_coins)),
    rpBenefit: money(totals.rp_benefit),
    rpBenefitText: totals.rp_benefit === null || totals.rp_benefit === undefined ? null : String(totals.rp_benefit),
    taxBreakdown: complete && totals.taxable_amount != null && totals.gst_amount != null
      ? {
          taxable_amount: String(totals.taxable_amount),
          gst_amount: String(totals.gst_amount),
          govt_fee_amount: String(totals.govt_fee ?? '0.00'),
          follow_up_fee_amount: String(totals.follow_up_fee ?? '0.00'),
        }
      : null,
    gstRate: complete && rates.length === 1 && Number(rates[0]) > 0 ? String(Number(rates[0])) : null,
    taxIncomplete: !complete,
    finalPayable: final !== null && Number.isFinite(final) && final >= 0 ? final : null,
    feeNotices: Array.isArray(raw.additional_fee_notices) ? raw.additional_fee_notices.map(String) : [],
  };
};

type ServicePreviewItem = {
  offer?: import('../../../common/order/appliedOffer').AppliedOffer | null;
  id: number | string;
  service_id: number | null;
  variant_id: number | null;

  service_name: string;
  variant_name: string;
  description: string;

  price: number;
  mrp: number;
  imageUrl?: string;

  documents: string[];

  isBundle?: boolean;
  bundle_items?: any[];
  /** Line customer_pricing: MRP / service price / RP Price exactly as Cart shows them. */
  pricing?: ServicePricing | null;
  priceMatchesCatalogue?: boolean | null;
};

type WalletCapabilities = {
  redemptionEnabled: boolean;
  /** Coins the customer can redeem on this checkout now (already capped by balance). */
  maxRedeemCoins: number;
  availableCoins: number;
  unavailableReason: string | null;
};

const parseWalletCapabilities = (raw: any): WalletCapabilities | null => {
  if (!raw || typeof raw !== 'object') return null;
  const n = (v: unknown) => { const x = Number(v); return Number.isFinite(x) && x > 0 ? x : 0; };
  return {
    redemptionEnabled: raw.redemption_enabled === true,
    maxRedeemCoins: Math.floor(n(raw.max_redeem_coins)),
    availableCoins: Math.floor(n(raw.available_coins)),
    unavailableReason: typeof raw.unavailable_reason === 'string' && raw.unavailable_reason.trim() ? raw.unavailable_reason.trim() : null,
  };
};

type PreviewSummary = {
  subtotal: number;
  discount: number;
  grandTotal: number;
  earnCoins: number;
  redeemCoins: number;
  maxRedeemCoins: number;
  walletBalance: number;
  /** Rupee value of the coins applied (server reward_discount). */
  rewardDiscount: number;
  /** summary.wallet_capabilities; null on servers that predate it (legacy behaviour). */
  wallet: WalletCapabilities | null;
  /** Why requested coins were not applied (redemption unavailable). */
  redemptionRefusedReason: string | null;
  /** Exact server amount; sent back as expected_payable. null until a preview loads. */
  finalPayable: number | null;
  taxBreakdown: TaxBreakdown | null;
  gstRate: string | null;
  /** Some lines have no configured GST rate: their prices already include GST. */
  taxIncomplete: boolean;
  /** The server bill and the final payable disagree: the preview can't be paid. */
  billMismatch: boolean;
  feeNotices: string[];
  /** summary.rp: this customer's RP Price for the whole order (server customerRp). */
  rp: CustomerRp | null;
  /** reward_discount as the server's decimal string, for display. */
  rewardDiscountText: string | null;
};

const waitForServicePayment = (milliseconds: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, milliseconds));

const pollServicePaymentStatus = async (parentOrderId: string) => {
  let response: any = null;

  for (let attempt = 0; attempt < 10; attempt += 1) {
    if (attempt > 0) await waitForServicePayment(2000);
    response = await checkServicePaymentStatus(parentOrderId);
    if (isServicePaymentVerified(response)) {
      return { outcome: 'paid' as const, response };
    }

    const status = String(response?.payment_status ?? response?.status ?? '').toLowerCase();
    if (['failed', 'cancelled', 'expired', 'refunded'].includes(status)) {
      return { outcome: 'failed' as const, response };
    }
  }

  return { outcome: 'pending' as const, response };
};

const parseMoney = (value: unknown): number => {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : 0;
  }

  const parsed = Number(String(value ?? '').replace(/[^0-9.]/g, ''));
  return Number.isFinite(parsed) ? parsed : 0;
};

const getFirstImage = (source: any, fields: string[]): string | undefined => {
  const field = fields.find((key) => {
    const value = source?.[key];
    return typeof value === 'string' && value.trim();
  });

  return field ? String(source[field]).trim() : undefined;
};

function normalizePreview(
  data: any,
  mode: 'buy_now' | 'cart',
  service_id?: number,
  variant_id?: number,
): { items: ServicePreviewItem[]; summary: PreviewSummary; booking: CheckoutBookingBlock | null } {
  const raw = data?.data ?? data ?? {};
  let sourceItems: any[] = [];

  if (mode === 'cart') {
    const bundles = raw?.bundles || [];
    const individualItems = raw?.individual_items || [];

    // ✅ Convert bundle → SINGLE ITEM
    const bundleCards = bundles.map((bundle: any) => {
      const bundleItems = bundle.items || [];
      // The server's bundle_total is authoritative.
      const displayPrice = parseMoney(bundle.bundle_total);

      // ✅ Merge documents (no duplicate)
      const allDocs = bundleItems.flatMap((i: any) =>
        (i.documents || []).map((d: any) => d.document_name)
      );

      const uniqueDocs = Array.from(new Set<string>(allDocs));

      return {
        id: `bundle-${bundle.bundle_id}`,
        service_id: null,
        variant_id: null,

        service_name: bundle.bundle_name || `Bundle (${bundleItems.length} Services)`,
        variant_name: 'Bundle Pack',
        description: bundle.bundle_description || `${bundleItems.length} services included`,

        price: displayPrice,
        mrp: displayPrice,
        imageUrl: getFirstImage(bundle, ['bundle_image']),

        documents: uniqueDocs,

        bundle_id: bundle.bundle_id,

        isBundle: true,
        bundle_items: bundleItems,
      };

    });


    sourceItems = [...bundleCards, ...individualItems];
  } else {
    // ✅ HANDLE BUNDLE PREVIEW
    if (raw?.bundle) {
      const bundle = raw.bundle;
      const bundleItems = bundle.items || [];
      // The server's bundle_total is authoritative.
      const displayPrice = parseMoney(bundle.bundle_total);

      const bundleCard = {
        id: `bundle-${bundle.bundle_id}`,
        service_id: null,
        variant_id: null,

        service_name: bundle.bundle_name || 'Bundle',
        variant_name: 'Bundle Pack',
        description: bundle.bundle_description || `${bundleItems.length} services included`,

        price: displayPrice,
        mrp: displayPrice,
        imageUrl: getFirstImage(bundle, ['bundle_image']),

        documents: [],

        isBundle: true,
        bundle_items: bundleItems,
        bundle_id: bundle.bundle_id,
      };

      sourceItems = [bundleCard]; // ✅ IMPORTANT
    } else {
      sourceItems = Array.isArray(raw?.items)
        ? raw.items
        : raw?.item
          ? [raw.item]
          : raw?.service
            ? [raw.service]
            : raw?.service_id || raw?.variant_id || raw?.image_url
              ? [raw]
              : [];
    }
  }
  const items: ServicePreviewItem[] = sourceItems
    .map((entry: any) => {
      const isBundle = entry?.isBundle === true || String(entry?.id).startsWith('bundle');

      if (isBundle) {
        return entry; // ✅ keep bundle intact
      }

      const parsedId = Number(entry?.id ?? entry?.cart_item_id ?? 0);
      const parsedServiceId = Number(entry?.service_id ?? service_id ?? 0);
      const parsedVariantId = Number(entry?.variant_id ?? variant_id ?? 0);
      const fallbackBuyNowId = mode === 'buy_now' ? 1 : 0;

      return {
        id: Number.isFinite(parsedId) && parsedId > 0 ? parsedId : fallbackBuyNowId,
        service_id: Number.isFinite(parsedServiceId) ? parsedServiceId : 0,
        variant_id: Number.isFinite(parsedVariantId) ? parsedVariantId : 0,

        service_name: String(entry?.service_name ?? entry?.title ?? 'Service').trim(),
        variant_name: String(entry?.variant_name ?? 'Plan').trim(),
        // Same label source as Cart: the variant title names "Default" variants.
        description: String(entry?.title ?? entry?.description ?? entry?.short_description ?? '').trim(),

        price: parseMoney(entry?.price),
        mrp: parseMoney(entry?.regular_price ?? entry?.original_price ?? entry?.mrp ?? entry?.price),
        offer: getAppliedOffer(entry),
        pricing: parseCustomerPricing(entry?.customer_pricing),
        priceMatchesCatalogue: typeof entry?.price_matches_catalogue === 'boolean' ? entry.price_matches_catalogue : null,

        imageUrl: getFirstImage(entry, ['image_url', 'variant_image']),

        documents: (() => {
          const docs = entry?.documents ?? entry?.required_documents ?? [];
          if (!Array.isArray(docs)) return [];
          return docs
            .map((d: any) => String(d?.document_name ?? d?.name ?? d ?? '').trim())
            .filter(Boolean);
        })(),
      };
    })
    .filter(
      (item) =>
        item.isBundle || // ✅ allow bundle
        (item.service_id > 0 && item.variant_id > 0)
    )
  const summaryRaw = raw?.summary ?? {};
  const bill = parseBill(summaryRaw.bill);

  // Every amount is the server's: the bill when present, else item_total, discount, coins and
  // the final payable. Nothing is added up or subtracted here.
  const subtotal = bill ? bill.regularPrice : parseMoney(summaryRaw.item_total ?? raw?.bundle?.bundle_total);
  const discount = bill ? bill.promoDiscount : parseMoney(summaryRaw.discount);
  // Coins and rupees are different units: the coin count is never read from reward_discount.
  const redeemCoins = Math.floor(parseMoney(summaryRaw.wallet_capabilities?.applied_redeem_coins ?? bill?.rpCoins ?? summaryRaw.redeem_coins));
  const finalRaw = summaryRaw.final_payable_amount ?? summaryRaw.total;
  const finalPayable = finalRaw === undefined || finalRaw === null || finalRaw === '' ? null : parseMoney(finalRaw);
  const booking = raw?.booking && typeof raw.booking === 'object' && Array.isArray(raw.booking.items)
    ? (raw.booking as CheckoutBookingBlock)
    : null;

  return {
    items,
    summary: {
      subtotal,
      discount,
      grandTotal: finalPayable ?? 0,
      earnCoins: getServiceBillEarnCoins(summaryRaw),
      redeemCoins,
      maxRedeemCoins: parseMoney(summaryRaw.max_redeem_coins),
      walletBalance: parseMoney(summaryRaw.wallet_balance),
      rewardDiscount: bill ? bill.rpBenefit : parseMoney(summaryRaw.reward_discount),
      wallet: parseWalletCapabilities(summaryRaw.wallet_capabilities),
      redemptionRefusedReason: typeof summaryRaw.redemption_refused_reason === 'string' ? summaryRaw.redemption_refused_reason : null,
      finalPayable,
      // Without a bill (older servers) the legacy breakdown has no rate: never guess one.
      taxBreakdown: bill ? bill.taxBreakdown : summaryRaw.tax_breakdown ?? null,
      gstRate: bill ? bill.gstRate : null,
      taxIncomplete: bill ? bill.taxIncomplete && bill.taxBreakdown === null : false,
      billMismatch: Boolean(bill && finalPayable !== null && bill.finalPayable !== null
        && Math.round(bill.finalPayable * 100) !== Math.round(finalPayable * 100)),
      feeNotices: bill?.feeNotices.length
        ? bill.feeNotices
        : Array.isArray(summaryRaw.additional_fee_notices) ? summaryRaw.additional_fee_notices.map(String) : [],
      rp: parseCustomerRp(summaryRaw.rp),
      rewardDiscountText: bill
        ? bill.rpBenefitText
        : summaryRaw.reward_discount === undefined || summaryRaw.reward_discount === null
          ? null
          : String(summaryRaw.reward_discount),
    },
    booking,
  };
}

/** Line id used by Booking Details for a preview booking item (matches BookingDetailsScreen). */
const bookingLineId = (item: BookingItemStatus, bundleId?: number) => {
  if (item.cart_item_id) return `ct-${item.cart_item_id}`;
  if (item.bundle_item_id && bundleId) return `bd-${bundleId}-${item.bundle_item_id}`;
  return `bn-${item.service_id}-${item.variant_id}`;
};

/** Reads the backend error body that CartAPI/BundleAPI rethrow (or an Axios error). */
const checkoutErrorOf = (e: any): { status: number; code: string | null; message: string; data: any } => ({
  status: Number(e?.response?.status ?? e?.status ?? 0),
  code: e?.code ?? e?.response?.data?.code ?? null,
  message: String(e?.message ?? e?.response?.data?.message ?? ''),
  data: e?.data ?? e?.response?.data?.data ?? null,
});

 

const serviceCheckoutQueryKey = (
  mode: 'buy_now' | 'cart',
  service_id?: number,
  variant_id?: number,
  redeemCoins = 0,
  bookingRefs = '',
  bundleId?: number,
) => {
  if (mode === 'buy_now') {
    return [...SERVICE_CHECKOUT_QUERY_KEY, 'buy-now', String(service_id ?? ''), String(variant_id ?? ''), String(bundleId ?? ''), redeemCoins, bookingRefs] as const;
  }
  return [...SERVICE_CHECKOUT_QUERY_KEY, 'cart', redeemCoins] as const;
};

/**
 * The services a checkout key is for, without the coins and booking refs that only
 * refresh the same bill. Two keys with the same target may share a placeholder bill;
 * a different service or variant must never show the previous one's items or documents.
 */
const checkoutTarget = (key: readonly unknown[]) =>
  key[SERVICE_CHECKOUT_QUERY_KEY.length] === 'buy-now'
    ? key.slice(0, SERVICE_CHECKOUT_QUERY_KEY.length + 4).join('|')
    : key.slice(0, SERVICE_CHECKOUT_QUERY_KEY.length + 1).join('|');

/**
 * Unpaid orders placed in this app session, by checkout identity. Place Order has no
 * idempotency key, so Continue to Pay resumes the existing order (create-order is idempotent
 * per parent order) instead of placing a second one, even after the screen remounts.
 */
const unresolvedOrders = new Map<string, string>();
/** The server refused to open a payment (e.g. RAZORPAY_LIVE_BLOCKED): don't create more orders. */
let paymentUnavailableMessage: string | null = null;
/** settle-zero-payable is switched off server-side: don't create ₹0 orders that can't settle. */
let zeroPayableUnavailableMessage: string | null = null;
/** A preview older than this is refreshed before paying. */
const PREVIEW_MAX_AGE_MS = 5 * 60 * 1000;
/** Axios errors with no server response: the request may or may not have reached the server. */
const isOutcomeUnknown = (e: any) =>
  ['ERR_NETWORK', 'ECONNABORTED', 'ETIMEDOUT'].includes(String(e?.code ?? '')) || (e?.isAxiosError === true && !e?.response);
const parsePaymentNextAction = (value: unknown): PaymentNextAction | undefined =>
  value === 'upload_documents' || value === 'upload_optional_documents_or_track' || value === 'track_service'
    ? value
    : undefined;

export default function ServiceCheckoutScreen({
  embedded = false,
  active = true,
  routeParams,
  onEditDetails,
  onPaymentComplete,
  onPaymentBusyChange,
  onDocumentsExpectedChange,
}: Props = {}) {

  const navigation = useNavigation<NavProps>();
  const servicesTheme = useServicesTheme();
  // The sticky CTA uses the safe area after MainLayout hides tabs on checkout.
  const stickyCTA = useStickyBottomCTA({ keyboardAware: false, tabBarAware: false }); // ServiceBottomBar hides while typing
  const queryClient = useQueryClient();
  const route = useRoute<RouteT>();
  const params = routeParams ?? route.params ?? {};
  const {
    mode: routeMode,
    service_id,
    variant_id,
    bundle_id,
    selected_items: routeSelectedItems,
    previewData: passedPreview,
    redeem_coins: initialRedeemCoins = 0,
    booking_ref,
    booking_refs,
  } = params;
  const mode = routeMode === 'buy_now' ? 'buy_now' : 'cart';
  const bookingRefsKey = (booking_refs ?? (booking_ref ? [booking_ref] : [])).join(',');

  const { isAuthenticated, user } = useAuth();
  const alert = useAlert();
  // Identifies this checkout for the unresolved-order guard.
  const checkoutIdentity = mode === 'cart'
    ? `cart:${user?.userId ?? user?.user_id ?? 0}`
    : `bn:${user?.userId ?? user?.user_id ?? 0}:${service_id ?? ''}:${variant_id ?? ''}:${bundle_id ?? ''}:${bookingRefsKey}`;
  // Place Order got no response (network): the booking may exist. Never retry blindly.
  const [outcomeUnknown, setOutcomeUnknown] = useState(false);

  const pulse = useRef(new Animated.Value(0)).current;
  const [placing, setPlacing] = useState(false);
  const [useRewardCoins, setUseRewardCoins] = useState(initialRedeemCoins > 0);
  const [requestedRedeemCoins, setRequestedRedeemCoins] = useState(initialRedeemCoins);
  const redeemCoinsForRequest = useRewardCoins ? requestedRedeemCoins : 0;
  const paymentFlowInProgress = useRef(false);
  const [removingId, setRemovingId] = useState<string | number | null>(null);
  const [hasStarted, setHasStarted] = useState(mode === 'buy_now' ? !!passedPreview : false);
  const isBuyNow = mode === 'buy_now';
  // ── redirect if not logged in ──────────────────────────────────────────────
  useEffect(() => {
    if (active && !isAuthenticated) {
      alert.info('Login Required', 'Please login to continue checkout.');
      navigation.goBack();
    }
  }, [active, alert, isAuthenticated, navigation]);

  useEffect(() => {
    onPaymentBusyChange?.(placing);
  }, [onPaymentBusyChange, placing]);

  // ── skeleton pulse animation ───────────────────────────────────────────────
  useEffect(() => {
    if (embedded && !active) return;
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0, duration: 700, useNativeDriver: true }),
      ]),
    );
    anim.start();
    return () => anim.stop();
  }, [active, embedded, pulse]);

  // ── address query ──────────────────────────────────────────────────────────
  const {
    data: address,
  } = useQuery({
    queryKey: addressesQueryKey,
    queryFn: fetchAllAddress,
    enabled: isAuthenticated && (!embedded || active),
    staleTime: TEN_MINUTES,
    gcTime: THIRTY_MINUTES,
    select: (res: any) => {
      const list = Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : [];
      return list.find((a: any) => Number(a?.is_default) === 1) ?? list[0] ?? null;
    },
  });

  // ── checkout/buy-now preview query ─────────────────────────────────────────
  const checkoutQueryKey = useMemo(
    () => serviceCheckoutQueryKey(mode, service_id, variant_id, redeemCoinsForRequest, bookingRefsKey, bundle_id),
    [bookingRefsKey, bundle_id, mode, redeemCoinsForRequest, service_id, variant_id],
  );

  const {
    data: checkoutData,
    isFetching: isCheckoutFetching,
    isPlaceholderData: isPreviewPlaceholder,
    dataUpdatedAt: previewUpdatedAt,
    error: checkoutError,
    refetch: refetchCheckout,
  } = useQuery({
    queryKey: checkoutQueryKey,
    queryFn: () => {
      if (mode === 'buy_now') {
        if (bundle_id) {
          return getBuyNowBundlePreview({
            bundle_id: Number(bundle_id),
            selected_items: routeSelectedItems ?? [],
            redeem_coins: redeemCoinsForRequest,
            booking_refs,
          });
        }
        // A booking journey always fetches a fresh preview with its draft.
        if (passedPreview && redeemCoinsForRequest === 0 && !booking_ref) return Promise.resolve(passedPreview);
        if (service_id && variant_id) {
          return getBuyNowPreview({ service_id, variant_id, redeem_coins: redeemCoinsForRequest, booking_ref });
        }
        return Promise.resolve({ data: { items: [], summary: {} } });
      }
      return getCheckoutPreview(redeemCoinsForRequest);
    },
    enabled: isAuthenticated && (!embedded || active),
    staleTime: 30 * 1000,
    gcTime: THIRTY_MINUTES,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
    // Keep the current service summary mounted during background refreshes
    // (coins toggled, draft re-saved, address selected), but never carry one
    // service's bill and documents over to a different service or variant.
    placeholderData: (previousData, previousQuery) =>
      previousQuery && checkoutTarget(previousQuery.queryKey) === checkoutTarget(checkoutQueryKey)
        ? previousData
        : undefined,
    select: (res: any) => normalizePreview(res, mode, service_id, variant_id),
    retry: 1,
    throwOnError: false,
  });

  useEffect(() => {
    if (isCheckoutFetching || checkoutData || checkoutError) {
      setHasStarted(true);
    }
  }, [isCheckoutFetching, checkoutData, checkoutError]);

  // ── derived values ─────────────────────────────────────────────────────────
  const items = useMemo(
    () => checkoutData?.items ?? [],
    [checkoutData?.items]
  );

  useEffect(() => {
    if (!checkoutData || !items.length) return;
    onDocumentsExpectedChange?.(items.some(item => item.documents.length > 0));
  }, [checkoutData, items, onDocumentsExpectedChange]);

  const summary = useMemo<PreviewSummary>(
    () => checkoutData?.summary ?? {
      subtotal: 0, discount: 0, grandTotal: 0, earnCoins: 0, redeemCoins: 0, maxRedeemCoins: 0, walletBalance: 0,
      rewardDiscount: 0, wallet: null, redemptionRefusedReason: null,
      finalPayable: null, taxBreakdown: null, gstRate: null, taxIncomplete: false, billMismatch: false, feeNotices: [], rp: null, rewardDiscountText: null,
    },
    [checkoutData?.summary]
  );

  // Coins the customer may redeem now: the server's wallet capability (already capped by
  // balance). Servers that predate wallet_capabilities keep the earlier rule.
  const redeemableCoins = summary.wallet
    ? (summary.wallet.redemptionEnabled ? summary.wallet.maxRedeemCoins : 0)
    : Math.min(summary.walletBalance, summary.maxRedeemCoins);
  // Paying the RP Price means asking the preview for exactly rp_redeem_coins; its
  // final_payable_amount then equals rp_price. Older servers: the wallet maximum.
  const coinsForRpPrice = summary.rp?.rpAvailable && summary.rp.rpRedeemCoins > 0
    ? Math.min(summary.rp.rpRedeemCoins, redeemableCoins)
    : redeemableCoins;

  // Redemption switched off server-side: never send coins Place Order would refuse.
  useEffect(() => {
    if (summary.wallet && !summary.wallet.redemptionEnabled && (useRewardCoins || requestedRedeemCoins > 0)) {
      setUseRewardCoins(false);
      setRequestedRedeemCoins(0);
    }
  }, [summary.wallet, useRewardCoins, requestedRedeemCoins]);

  // ── booking readiness ─────────────────────────────────────────────────────
  const booking = checkoutData?.booking ?? null;
  const bookingItems = useMemo(() => booking?.items ?? [], [booking?.items]);
  // The new journey never pays without complete details, whatever the server's
  // enforcement setting: every line must be present and "complete".
  const bookingProblem: string | null = !checkoutData
    ? null
    : !booking || !booking.available
      ? 'Booking details are unavailable right now. Please try again shortly.'
      : !booking.ready || !bookingItems.length || bookingItems.some(item => item.status !== 'complete')
        ? 'Some booking details are missing. Review them to continue.'
        : null;
  const addressLabel = booking?.required_address_type === 'service_location' ? 'Service Address' : 'Billing Address';

  const completePayment = useCallback((result: CheckoutPaymentCompletion) => {
    if (embedded && onPaymentComplete) {
      onPaymentComplete(result);
      return;
    }
    navigation.reset({
      index: 1,
      routes: [{ name: 'Home' }, { name: 'BookingSuccess', params: result }],
    });
  }, [embedded, navigation, onPaymentComplete]);

  // Everything Continue to Pay needs besides booking details and an address. The preview must be
  // the current one (not a placeholder from another coin selection), agree with its own bill, and
  // belong to the selected service; payment must not be known to be unavailable.
  const payBlockReason: string | null = outcomeUnknown
    ? "We couldn't confirm whether your last attempt created a booking. Check My Orders before trying again."
    : paymentUnavailableMessage
      ? paymentUnavailableMessage
      : checkoutError
        ? 'We could not update your bill. Try refreshing the price.'
      : !checkoutData || isPreviewPlaceholder
        ? null
        : summary.billMismatch
          ? 'We could not confirm your total. Pull down to refresh it.'
          : mode === 'buy_now' && !bundle_id && (items.length !== 1 || Number(items[0]?.variant_id) !== Number(variant_id))
            ? 'The selected service option changed. Go back and choose it again.'
            : summary.finalPayable === 0 && zeroPayableUnavailableMessage
              ? zeroPayableUnavailableMessage
              : null;

  const openBookingDetails = useCallback((editLineId?: string) => {
    if (embedded) {
      onEditDetails?.(editLineId);
      return;
    }
    if (mode === 'cart') {
      navigation.navigate('BookingDetails', { mode: 'cart', editLineId });
    } else if (bundle_id) {
      navigation.navigate('BookingDetails', {
        mode: 'bundle',
        bundleId: Number(bundle_id),
        selectedItems: routeSelectedItems ?? [],
        editLineId,
      });
    } else if (service_id && variant_id) {
      navigation.navigate('BookingDetails', { mode: 'buy_now', serviceId: service_id, variantId: variant_id, editLineId });
    }
  }, [bundle_id, embedded, mode, navigation, onEditDetails, routeSelectedItems, service_id, variant_id]);

  const addressLine = address
    ? [address.address1, address.city, address.state ?? address.state_name, address.zipcode]
      .map((p: any) => String(p ?? '').trim())
      .filter(Boolean)
      .join(', ')
    : '';

  const handlePlaceOrder = useCallback(async () => {
    if (paymentFlowInProgress.current) return;
    paymentFlowInProgress.current = true;
    let createdParentOrderId: string | null = null;

    // Booking details must be complete before any order is created.
    if (bookingProblem) {
      paymentFlowInProgress.current = false;
      Alert.alert('Booking details needed', bookingProblem, [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Review Details', onPress: () => openBookingDetails(bookingItems.find(item => item.status !== 'complete') ? bookingLineId(bookingItems.find(item => item.status !== 'complete') as BookingItemStatus, bundle_id) : undefined) },
      ]);
      return;
    }
    if (payBlockReason) {
      paymentFlowInProgress.current = false;
      Alert.alert('Payment not available', payBlockReason);
      return;
    }
    // Only the current, fully loaded preview can be paid.
    if (isCheckoutFetching || isPreviewPlaceholder || !checkoutData) {
      paymentFlowInProgress.current = false;
      return;
    }
    if (Date.now() - previewUpdatedAt > PREVIEW_MAX_AGE_MS) {
      paymentFlowInProgress.current = false;
      await refetchCheckout().catch(() => undefined);
      Alert.alert('Total refreshed', 'We updated your total. Review it, then tap Continue to Pay.');
      return;
    }
    const expectedPayable = summary.finalPayable;
    if (expectedPayable === null || !Number.isFinite(expectedPayable) || expectedPayable < 0) {
      paymentFlowInProgress.current = false;
      return;
    }
    const sentRefs = booking_refs ?? (booking_ref ? [booking_ref] : []);

    // Failed / unsure payments go to the order, which has its own "Pay now".
    // (The order already exists and the cart was consumed: rebuilding the cart
    // would create new cart lines and lose their booking details.)
    const openOrder = (parentOrderId: string) =>
      navigation.reset({
        index: 1,
        routes: [{ name: 'Home' }, { name: 'ServiceOrderDetail', params: { parent_order_id: parentOrderId } }],
      });

    // An order from this checkout is still unpaid: resume it, never place a second one.
    const existingOrder = unresolvedOrders.get(checkoutIdentity);
    if (existingOrder) {
      let status = '';
      try {
        const res = await checkServicePaymentStatus(existingOrder);
        status = String(res?.payment_status ?? '').toLowerCase();
      } catch (statusError: any) {
        if (Number(statusError?.response?.status ?? statusError?.status) === 404) status = 'missing';
      }
      if (status === 'missing') {
        unresolvedOrders.delete(checkoutIdentity);
      } else {
        paymentFlowInProgress.current = false;
        if (status === 'paid') unresolvedOrders.delete(checkoutIdentity);
        alert.info?.(
          status === 'paid' ? 'Already paid' : 'Booking already created',
          status === 'paid'
            ? 'This booking is already paid.'
            : 'Complete the payment from your booking. A second booking is not created.',
        );
        openOrder(existingOrder);
        return;
      }
    }

    try {
      if (placing) {
        __DEV__ && console.log("⏸️ Order placement already in progress");
        paymentFlowInProgress.current = false;
        return;
      }
      setPlacing(true);

      __DEV__ && console.log("📦 Creating order...");
      const address_id = Number(address?.id ?? (address as any)?.address_id ?? 0);
      if (!address_id) {
        setPlacing(false);
        paymentFlowInProgress.current = false;
        Alert.alert(
          appI18n.t('common:selectAddress'),
          appI18n.t('common:chooseAddress'),
          [
            { text: appI18n.t('common:cancel'), style: "cancel" },
            { text: "Add Address", onPress: () => navigation.navigate('AddressSelect') },
          ],
        );
        return;
      }

      // ✅ Step 1: Create Order via API
      let orderRes;
      if (mode === "buy_now" && bundle_id) {
        const selected_items = (routeSelectedItems?.length ? routeSelectedItems : items
          .flatMap((item) => item.bundle_items ?? [])
          .map((i: any) => Number(i.bundle_item_id ?? i.item_id ?? i.id)))
          .filter((id) => Number.isFinite(id) && id > 0);

        orderRes = await buyNowBundle({
          bundle_id: Number(bundle_id),
          selected_items,
          address_id,
          redeem_coins: redeemCoinsForRequest,
          booking_refs: sentRefs,
          expected_payable: expectedPayable,
        });
      } else if (mode === "buy_now" && service_id && variant_id) {
        orderRes = await placeBuyNowOrder({
          service_id: Number(service_id),
          variant_id: Number(variant_id),
          address_id,
          redeem_coins: redeemCoinsForRequest,
          booking_ref,
          expected_payable: expectedPayable,
        });
      } else {
        orderRes = await placeCartOrder({ address_id, redeem_coins: redeemCoinsForRequest, expected_payable: expectedPayable });
      }

      // Check for explicit API failure
      if (orderRes?.success === false) {
        setPlacing(false);
        paymentFlowInProgress.current = false;
        const serverMessage =
          orderRes.message ||
          orderRes.error ||
          orderRes.details ||
          "Order creation failed";
        console.error("❌ Order API returned failure");
        Alert.alert("Checkout failed", String(serverMessage));
        return;
      }

      // Extract numeric order ID for navigation
      const numeric_order_id = Number(
        orderRes?.data?.order?.id ??
        orderRes?.data?.orders?.[0]?.id ??
        orderRes?.data?.order_id ??
        orderRes?.data?.id ??
        orderRes?.order?.id ??
        orderRes?.id ??
        0
      );

      // Extract UUID/string parent_order_id for payment API
      // Prefer uuid fields, fallback to numeric id as string
      const raw_uuid =
        orderRes?.data?.order?.uuid ??
        orderRes?.data?.order?.parent_order_id ??
        orderRes?.data?.uuid ??
        orderRes?.data?.parent_order_id ??
        orderRes?.uuid;

      const parent_order_id: string = raw_uuid
        ? String(raw_uuid).trim()
        : String(numeric_order_id);
      createdParentOrderId = parent_order_id;
      unresolvedOrders.set(checkoutIdentity, parent_order_id);

      if (!Number.isFinite(numeric_order_id) || numeric_order_id <= 0) {
        setPlacing(false);
        paymentFlowInProgress.current = false;
        console.error("❌ Order ID extraction failed");
        Alert.alert("Order Error", "Failed to create order. Please try again.");
        return;
      }

      __DEV__ && console.log("✅ Order created successfully:", { numeric_order_id, parent_order_id, mode });

      // Place Order consumed the drafts and froze the booking on the order.
      sentRefs.forEach(forgetBookingRefValue);
      await queryClient.invalidateQueries({ queryKey: SERVICE_CART_QUERY_KEY });
      const serviceNames = items.map(item => item.service_name).filter(Boolean);

      // ₹0 payable: confirm through the server's zero-payable settlement, never Razorpay.
      if (expectedPayable === 0) {
        try {
          const settled = await settleZeroPayableOrder(parent_order_id);
          unresolvedOrders.delete(checkoutIdentity);
          setPlacing(false);
          paymentFlowInProgress.current = false;
          await queryClient.invalidateQueries({ queryKey: SERVICE_CHECKOUT_QUERY_KEY });
          completePayment({
            parent_order_id,
            order_id: numeric_order_id,
            booking_references: settled?.data?.booking_references,
            next_action: parsePaymentNextAction(settled?.data?.next_action),
            documents_required: settled?.data?.documents_required,
            documents_optional: settled?.data?.documents_optional,
            service_names: serviceNames,
          });
        } catch (settleError) {
          const err = checkoutErrorOf(settleError);
          if (err.code === 'SERVICE_ZERO_PAYABLE_DISABLED') {
            zeroPayableUnavailableMessage = err.message || 'Bookings fully covered by RP coins are not available right now.';
          }
          setPlacing(false);
          paymentFlowInProgress.current = false;
          alert.info?.('Booking not confirmed', err.message || "We couldn't confirm this booking. Check it from your orders.");
          openOrder(parent_order_id);
        }
        return;
      }

      // ✅ Step 2: Create Payment Order
      __DEV__ && console.log("💳 Creating payment order with parent_order_id:", parent_order_id);
      const paymentRes = await createServicePaymentOrder(parent_order_id);
      const paymentData = paymentRes.data;

      if (!paymentData?.key || !paymentData?.orderId || !Number(paymentData?.amount)) {
        throw new Error("Invalid payment order response");
      }

      const options = {
        key: paymentData.key,
        amount: paymentData.amount,
        currency: paymentData.currency || "INR",
        order_id: paymentData.orderId,
        name: "Reward Planners",
        description: "Service Payment",
        theme: { color: "#8665FF" },
      };

      setPlacing(false);

      // ✅ Step 3: Open Razorpay Checkout
      RazorpayCheckout.open(options)
        .then(async (response) => {
          try {
            setPlacing(true);
            let paymentOutcome: 'paid' | 'failed' | 'pending' = 'pending';
            let verified: Partial<VerifyPaymentData> | null = null;

            try {
              const verifyRes = await verifyServicePayment({
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
              });

              paymentOutcome = isServicePaymentVerified(verifyRes) ? 'paid' : 'pending';
              verified = verifyRes?.data ?? null;
            } catch (verifyError) {
              console.error("⚠️ Direct verification failed; polling status:", (verifyError as { status?: number })?.status);
            }

            if (paymentOutcome !== 'paid') {
              const statusResult = await pollServicePaymentStatus(parent_order_id);
              paymentOutcome = statusResult.outcome;
            }

            setPlacing(false);
            paymentFlowInProgress.current = false;

            if (paymentOutcome === 'paid') {
              unresolvedOrders.delete(checkoutIdentity);
              await queryClient.invalidateQueries({ queryKey: SERVICE_CART_QUERY_KEY });
              await queryClient.invalidateQueries({ queryKey: SERVICE_CHECKOUT_QUERY_KEY });
              // Booking Successful replaces the journey: back never reopens a paid checkout.
              completePayment({
                parent_order_id: verified?.parent_order_id || parent_order_id,
                order_id: numeric_order_id,
                booking_references: verified?.booking_references,
                next_action: parsePaymentNextAction(verified?.next_action),
                documents_required: verified?.documents_required,
                documents_optional: verified?.documents_optional,
                service_names: serviceNames,
              });
              return;
            }

            if (paymentOutcome === 'failed') {
              alert.error?.("Payment Failed", "The payment didn't go through. You can try again from your booking.");
              openOrder(parent_order_id);
              return;
            }

            alert.info?.("Confirming Payment", "We're confirming your payment. Please do not pay again.");
            openOrder(parent_order_id);
          } catch {
            console.error("❌ Post-payment flow failed");
            setPlacing(false);
            paymentFlowInProgress.current = false;
            alert.info?.("Confirming Payment", "We're confirming your payment. Please do not pay again.");
            openOrder(parent_order_id);
          }
        })
        .catch(async (error: any) => {
          setPlacing(false);
          console.error("❌ Payment cancelled/failed:", error?.code ?? "");

          const errorCode = String(error?.code ?? "");
          const errorText =
            error?.description ||
            error?.message ||
            error?.error?.description ||
            "";

          const isUserCancelled =
            errorCode === "0" ||
            errorCode === "1" ||
            /cancel|cancelled|dismiss|closed|back/i.test(String(errorText));

          try {
            const statusResult = await pollServicePaymentStatus(parent_order_id);
            paymentFlowInProgress.current = false;

            if (statusResult.outcome === 'paid') {
              unresolvedOrders.delete(checkoutIdentity);
              // Confirmed by status polling (no verify response): Booking Successful
              // reads the order's documents to choose the next step.
              completePayment({
                parent_order_id,
                order_id: numeric_order_id,
                service_names: serviceNames,
              });
              return;
            }

            if (statusResult.outcome === 'failed') {
              alert.error?.(
                isUserCancelled ? "Payment Cancelled" : "Payment Failed",
                "The payment wasn't completed. You can pay from your booking when you're ready.",
              );
              openOrder(parent_order_id);
              return;
            }

            // Dismissing the SDK is not proof the payment failed.
            alert.info?.("Confirming Payment", "We're confirming your payment. Please do not pay again.");
            openOrder(parent_order_id);
          } catch {
            paymentFlowInProgress.current = false;
            alert.info?.("Confirming Payment", "We're confirming your payment. Please do not pay again.");
            openOrder(parent_order_id);
            return;
          }
        });
    } catch (e: any) {
      setPlacing(false);
      paymentFlowInProgress.current = false;

      if (Number(e?.response?.status) === 401) {
        alert.info?.("Session Expired", "Please login again");
        navigation.goBack();
        return;
      }

      const err = checkoutErrorOf(e);

      // The order exists: never create a second one. Resume it instead.
      if (createdParentOrderId) {
        if (err.code === 'RAZORPAY_LIVE_BLOCKED') {
          paymentUnavailableMessage = err.message || 'Online payment is not available right now.';
        }
        const known = ['RAZORPAY_LIVE_BLOCKED', 'SERVICE_PAYMENT_CLOSED', 'SERVICE_ORDER_EXPIRED'].includes(String(err.code));
        alert.info?.(
          'Payment not started',
          known && err.message ? err.message : 'Your booking was created. Continue from the booking to complete payment.',
        );
        openOrder(createdParentOrderId);
        return;
      }

      // No response to Place Order: the booking may already exist. Don't retry blindly.
      if (isOutcomeUnknown(e)) {
        setOutcomeUnknown(true);
        Alert.alert(
          'Connection problem',
          "We couldn't confirm whether your booking was created. Check My Orders before trying again.",
          [
            { text: 'Close', style: 'cancel' },
            { text: 'View My Orders', onPress: () => navigation.navigate('MyOrder') },
          ],
        );
        return;
      }

      console.error("❌ Place order refused:", err.status, err.code);

      switch (err.code) {
        case 'BOOKING_DETAILS_REQUIRED':
        case 'BOOKING_DETAILS_INVALID':
        case 'BOOKING_VARIANT_CHANGED': {
          const failing = Array.isArray(err.data?.items) ? (err.data.items as BookingItemStatus[]) : [];
          const firstLine = failing[0] ? bookingLineId(failing[0], bundle_id) : undefined;
          Alert.alert(
            err.code === 'BOOKING_VARIANT_CHANGED' ? 'Service option changed' : 'Booking details need attention',
            err.message || 'Review the booking details before paying.',
            [{ text: 'Review Details', onPress: () => openBookingDetails(firstLine) }],
          );
          refetchCheckout().catch(() => undefined);
          return;
        }
        case 'SERVICE_PRICE_CHANGED': {
          // New total from the server; the customer must accept it before paying.
          await refetchCheckout().catch(() => undefined);
          const newPayable = err.data?.payable !== undefined ? formatInr(String(err.data.payable)) : null;
          Alert.alert(
            'Price updated',
            newPayable
              ? `The amount payable is now ${newPayable}. Review the updated total, then tap Continue to Pay.`
              : err.message || 'The amount payable changed. Review the updated total, then tap Continue to Pay.',
          );
          return;
        }
        case 'SERVICE_ENQUIRY_ONLY':
          Alert.alert(
            'Available by enquiry',
            err.message || 'This service can no longer be booked online. You can send an enquiry instead.',
            [{ text: 'OK', onPress: () => navigation.goBack() }],
          );
          return;
        case 'SERVICE_SETTLEMENT_DISABLED':
          // Coins can't be redeemed right now. Only with the customer's consent,
          // fetch a fresh no-coins preview; they see the new total before paying.
          Alert.alert(
            'RP coins unavailable',
            'RP coin redemption is temporarily unavailable for this booking. Your coins have not been used. You can pay the full amount instead.',
            [
              { text: 'Cancel', style: 'cancel' },
              {
                text: 'Continue Without RP Coins',
                onPress: () => {
                  setUseRewardCoins(false);
                  setRequestedRedeemCoins(0);
                },
              },
            ],
          );
          return;
        default:
          alert.error?.("Error", err.message || "We couldn't place your booking. Please try again.");
      }
    }
  }, [mode, service_id, variant_id, bundle_id, routeSelectedItems, address, navigation, placing, alert, items, queryClient, refetchCheckout, redeemCoinsForRequest, bookingProblem, openBookingDetails, bookingItems, summary.finalPayable, booking_ref, booking_refs, checkoutData, checkoutIdentity, isCheckoutFetching, isPreviewPlaceholder, payBlockReason, previewUpdatedAt, completePayment]);
  const handleRemoveFromCheckout = useCallback(async (item: ServicePreviewItem) => {
    if (mode !== 'cart' || !item.id) return;
    if (removingId === item.id) return;

    try {
      setRemovingId(item.id);
      queryClient.setQueriesData(
        { queryKey: SERVICE_CHECKOUT_QUERY_KEY },
        (oldData: any) => {
          if (!oldData?.items || !Array.isArray(oldData.items)) return oldData;
          return {
            ...oldData,
            items: oldData.items.filter((existing: ServicePreviewItem) => existing.id !== item.id),
          };
        },
      );

      if (item.isBundle && item.bundle_items) {
        await Promise.all(
          item.bundle_items.map((i: any) =>
            removeServiceCartItem(Number(i.id)) // ✅ force number
          )
        );
      } else {
        await removeServiceCartItem(Number(item.id)); // ✅ FIX
      }
      // ✅ Invalidate both caches; active checkout query will refetch automatically.
      await queryClient.invalidateQueries({ queryKey: SERVICE_CART_QUERY_KEY });
      await queryClient.invalidateQueries({ queryKey: SERVICE_CHECKOUT_QUERY_KEY });

    } catch {
      console.error("❌ Failed to remove item");
      // Revert optimistic state when backend removal fails.
      await queryClient.invalidateQueries({ queryKey: SERVICE_CHECKOUT_QUERY_KEY });
      alert.error?.("Error", "Failed to remove item. Please try again.");
    } finally {
      setRemovingId(null);
    }
  }, [mode, queryClient, removingId, alert]);

  // ── loading skeleton ───────────────────────────────────────────────────────
  const isLoading =
    isAuthenticated &&
    (!hasStarted || (!checkoutData && isCheckoutFetching));

  if (isLoading) {
    return (
      <View style={[styles.container, { backgroundColor: servicesTheme.colors.background }]}>
        {!embedded ? <ScreenHeader title="Review & Pay" onBackPress={() => navigation.goBack()} compact /> : null}
        <View style={styles.loadingWrapper}>
          <View style={[styles.checkoutSkeletonCard, { backgroundColor: servicesTheme.colors.surface }]}>
            <SkeletonBox pulse={pulse} width="60%" height={24} borderRadius={10} />
            <SkeletonBox pulse={pulse} width="100%" height={84} borderRadius={14} style={styles.checkoutSkeletonGap} />
            <SkeletonBox pulse={pulse} width="100%" height={112} borderRadius={14} style={styles.checkoutSkeletonGap} />
            <SkeletonBox pulse={pulse} width="100%" height={112} borderRadius={14} style={styles.checkoutSkeletonGap} />
            <SkeletonBox pulse={pulse} width="88%" height={50} borderRadius={12} style={styles.checkoutSkeletonGapLg} />
          </View>
        </View>
      </View>
    );
  }

  if (checkoutError && !checkoutData) {
    return (
      <View style={[styles.container, { backgroundColor: servicesTheme.colors.background }]}>
        {!embedded ? <ScreenHeader title="Review & Pay" onBackPress={() => navigation.goBack()} compact /> : null}
        <View style={styles.problem}>
          <MaterialIcons name="error-outline" size={18} color="#B45309" />
          <Text style={styles.problemText}>We could not load your bill.</Text>
          <TouchableOpacity accessibilityRole="button" onPress={() => { void refetchCheckout(); }}>
            <Text style={[styles.changeText, { color: servicesTheme.colors.primary }]}>Try again</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  // ── empty state ────────────────────────────────────────────────────────────
  if (!isLoading && hasStarted && !isCheckoutFetching && items.length === 0) {
    return (
      <View style={[styles.container, { backgroundColor: servicesTheme.colors.background }]}>
        {!embedded ? <ScreenHeader title="Review & Pay" onBackPress={() => navigation.goBack()} compact /> : null}
        <EmptyCart
          variant="services"
          onBrowse={() => embedded ? onEditDetails?.() : navigation.goBack()}
          message={
            isBuyNow
              ? 'Unable to load the selected item. Please login and try again.'
              : 'Your service cart is empty. Add services to continue.'
          }
        />
      </View>
    );
  }

  // ── main checkout UI ───────────────────────────────────────────────────────
  return (
    <View style={[styles.container, { backgroundColor: servicesTheme.colors.background }]}>
      {!embedded ? (
        <>
          <ScreenHeader title="Review & Pay" onBackPress={() => navigation.goBack()} compact />
          <BookingProgress
            step={2}
            canNavigateToStep={target => target === 1}
            onStepPress={target => {
              if (target === 1) openBookingDetails();
            }}
          />
        </>
      ) : null}

      <ScrollView
        contentContainerStyle={{ paddingBottom: stickyCTA.ctaHeight + 12 }}
        showsVerticalScrollIndicator={false}
      >
        {/* Selected services: same card as the cart */}
        {items.map((item, idx) => (
          <CartCard
            key={`${item.id}-${item.service_id}-${item.variant_id}-${idx}`}
            id={item.id}
            offer={item.offer}
            serviceName={item.service_name}
            variantName={item.variant_name}
            description={item.description}
            price={item.price}
            mrp={item.mrp}
            imageUrl={item.imageUrl}
            documents={item.documents}
            isBundle={item.isBundle}
            pricing={item.pricing}
            priceMatchesCatalogue={item.priceMatchesCatalogue}
            removing={removingId === item.id}
            onRemove={mode === 'cart' && !item.isBundle ? () => handleRemoveFromCheckout(item) : undefined}
          />
        ))}

        {/* Applicant summary (masked by the server) */}
        {bookingItems.length ? (
          <View style={[styles.card, { backgroundColor: servicesTheme.colors.surface, borderColor: servicesTheme.colors.border }]}>
            <View style={styles.sectionHead}>
              <MaterialIcons name="assignment-ind" size={17} color={servicesTheme.colors.primaryDark} />
              <Text accessibilityRole="header" style={[styles.sectionTitle, { color: servicesTheme.colors.textStrong }]}>Booking details</Text>
            </View>
            {bookingItems.map(item => (
              <View key={item.key} style={[styles.applicantRow, { borderTopColor: servicesTheme.colors.divider }]}>
                <View style={styles.applicantBody}>
                  {bookingItems.length > 1 ? (
                    <Text style={[styles.applicantService, { color: servicesTheme.colors.muted }]} numberOfLines={1}>{item.service_name}</Text>
                  ) : null}
                  {item.applicant ? (
                    <>
                      <Text style={[styles.applicantName, { color: servicesTheme.colors.textStrong }]}>
                        {item.applicant.name}
                        {item.applicant.applicant_type === 'self' ? ' (You)' : item.applicant.relationship ? ` · ${relationshipLabel(item.applicant.relationship)}` : ''}
                      </Text>
                      {item.applicant.mobile ? (
                        <Text style={[styles.applicantMeta, { color: servicesTheme.colors.muted }]}>{item.applicant.mobile}</Text>
                      ) : null}
                    </>
                  ) : null}
                  {item.status !== 'complete' ? (
                    <Text style={styles.applicantWarn}>{item.status === 'missing' ? 'Details not added' : 'Needs attention'}</Text>
                  ) : null}
                </View>
                <ServiceCardPressable
                  onPress={() => openBookingDetails(bookingLineId(item, bundle_id))}
                  style={[styles.inlineAction, { backgroundColor: servicesTheme.colors.iconBg }]}
                  accessibilityLabel={`${item.status === 'missing' ? 'Add' : 'Edit'} booking details for ${item.service_name}`}
                  hitSlop={4}
                >
                  <Text style={[styles.inlineActionText, { color: servicesTheme.colors.primaryDark }]}>{item.status === 'missing' ? 'Add' : 'Edit'}</Text>
                </ServiceCardPressable>
              </View>
            ))}
          </View>
        ) : null}

        {/* Address card */}
        <View style={[styles.card, { backgroundColor: servicesTheme.colors.surface, borderColor: servicesTheme.colors.border }]}>
          <View style={styles.addressRow}>
            <View style={[styles.addressIcon, { backgroundColor: servicesTheme.colors.iconBg }]}>
              <MaterialCommunityIcons name={addressLabel === 'Service Address' ? 'map-marker' : 'home-variant'} size={17} color={servicesTheme.colors.primaryDark} />
            </View>
            <View style={styles.addressBody}>
              <Text style={[styles.addressTitle, { color: servicesTheme.colors.textStrong }]}>
                {address ? `${addressLabel} · ${address.contact_name || 'You'}` : `Add a ${addressLabel.toLowerCase()}`}
              </Text>
              {address ? (
                <Text style={[styles.addressSub, { color: servicesTheme.colors.muted }]} numberOfLines={2}>{addressLine}</Text>
              ) : (
                <Text style={[styles.addressSub, { color: servicesTheme.colors.muted }]}>
                  Required to continue
                </Text>
              )}
            </View>
            <ServiceCardPressable
              onPress={() => navigation.navigate('AddressSelect')}
              style={[styles.inlineAction, { backgroundColor: servicesTheme.colors.iconBg }]}
              accessibilityLabel={`${address ? 'Change' : 'Add'} ${addressLabel.toLowerCase()}`}
              hitSlop={4}
            >
              <Text style={[styles.inlineActionText, { color: servicesTheme.colors.primaryDark }]}>{address ? 'Change' : 'Add'}</Text>
            </ServiceCardPressable>
          </View>
        </View>

        {payBlockReason ? (
          <View style={styles.problem}>
            <MaterialIcons name="error-outline" size={18} color="#B45309" />
            <Text style={styles.problemText}>{payBlockReason}</Text>
            {checkoutError ? (
              <TouchableOpacity accessibilityRole="button" onPress={() => { void refetchCheckout(); }} disabled={isCheckoutFetching}>
                <Text style={[styles.changeText, { color: servicesTheme.colors.primary }]}>Retry</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        ) : null}

        {bookingProblem ? (
          <View style={styles.problem}>
            <MaterialIcons name="error-outline" size={18} color="#B45309" />
            <Text style={styles.problemText}>{bookingProblem}</Text>
          </View>
        ) : null}

        {/* Bill details (server amounts only) */}
        <ServiceBillCard
          itemTotal={summary.subtotal}
          discount={summary.discount}
          coinsUsed={summary.redeemCoins}
          coinsValue={summary.rewardDiscount}
          total={summary.grandTotal}
          refreshing={isCheckoutFetching || isPreviewPlaceholder}
          // Redemption only when the server says it is enabled for services. Toggling asks
          // the server for a fresh preview; every amount shown comes back from it.
          rewards={redeemableCoins > 0 || useRewardCoins ? {
            available: summary.wallet ? summary.wallet.availableCoins : summary.walletBalance,
            maxEligible: redeemableCoins,
            selected: summary.redeemCoins,
            benefit: summary.redeemCoins > 0 ? formatInr(summary.rewardDiscountText) : null,
            rpPrice: summary.rp?.rpAvailable ? formatInr(summary.rp.rpPrice) : null,
            enabled: useRewardCoins,
            disabled: placing,
            onToggle: (enabled) => {
              setUseRewardCoins(enabled);
              setRequestedRedeemCoins(enabled ? coinsForRpPrice : 0);
            },
          } : null}
          earnCoins={summary.earnCoins}
          rewardsNote={redeemableCoins === 0 || (useRewardCoins && summary.redeemCoins === 0 && !isCheckoutFetching)
            ? summary.redemptionRefusedReason ?? summary.rp?.unavailableReason ?? summary.wallet?.unavailableReason
              ?? (useRewardCoins ? 'No RP coins could be applied to this bill.' : null)
            : null}
          taxBreakdown={summary.taxBreakdown}
          gstRate={summary.gstRate}
          feeNotices={summary.feeNotices}
          footnote={summary.taxIncomplete
            ? 'Prices include applicable GST. Documents are uploaded after payment.'
            : 'Inclusive of applicable taxes. Documents are uploaded after payment.'}
        />

      </ScrollView>

      {/* Pay Now */}
      <ServiceBottomBar
        price={!isCheckoutFetching && !isPreviewPlaceholder && summary.finalPayable !== null ? formatInr(String(summary.finalPayable)) ?? null : null}
        caption={`Total · ${items.length === 1 ? '1 service' : `${items.length} services`}`}
        label="Pay Now"
        loading={placing}
        // No pay while pricing loads, details are incomplete or the address is missing.
        disabled={isCheckoutFetching || isPreviewPlaceholder || Boolean(bookingProblem) || Boolean(payBlockReason) || !address || summary.finalPayable === null}
        onPress={handlePlaceOrder}
        bottomOffset={stickyCTA.bottomOffset}
        onLayout={stickyCTA.onCtaLayout}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F9FAFB' },

  // skeleton
  loadingWrapper: { flex: 1, padding: 16 },
  checkoutSkeletonCard: { backgroundColor: '#FFF', borderRadius: 16, padding: 16, elevation: 2 },
  checkoutSkeletonGap: { marginTop: 12 },
  checkoutSkeletonGapLg: { marginTop: 20 },

  // shared card
  card: {
    backgroundColor: '#FFF',
    marginHorizontal: 14,
    marginTop: 8,
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: '#EDE9FE',
  },

  // address card
  addressRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  addressIcon: { width: 28, height: 28, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  addressBody: { flex: 1 },
  addressTitle: { fontSize: 13, fontWeight: '700' },
  inlineAction: { paddingHorizontal: 8, minHeight: 36, justifyContent: 'center', borderRadius: 8 },
  inlineActionText: { fontSize: 12, fontWeight: '700', textAlign: 'center' },
  changeText: { fontSize: 13, fontWeight: '600', color: '#7C3AED', marginLeft: 8 },
  addressSub: { marginTop: 2, fontSize: 12, lineHeight: 16 },

  // service item card
  itemRow: { flexDirection: 'row', gap: 12 },
  iconBg: {
    width: 72,
    height: 72,
    backgroundColor: '#EDE9FE',
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    flexShrink: 0,
  },
  itemImage: {
    width: 58,
    height: 62,
    borderRadius: 8,
  },
  itemInfo: { flex: 1 },
  itemTopActions: { alignItems: 'flex-end' },
  removeBtn: {
    backgroundColor: '#FEE2E2',
    borderColor: '#FCA5A5',
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  removeBtnText: { fontSize: 12, color: '#B91C1C', fontWeight: '700' },
  serviceName: { fontSize: 15, fontWeight: '700', color: '#111827', lineHeight: 20 },
  variantTag: {
    marginTop: 4,
    alignSelf: 'flex-start',
    backgroundColor: '#EDE9FE',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  variantText: { color: '#7C3AED', fontSize: 11, fontWeight: '700' },
  descText: { marginTop: 5, fontSize: 12, color: '#6B7280', lineHeight: 16 },
  priceRow: { flexDirection: 'row', alignItems: 'center', marginTop: 8, flexWrap: 'wrap', gap: 6 },
  priceText: { fontSize: 17, fontWeight: '800', color: '#065F46' },
  mrpText: { fontSize: 13, color: '#9CA3AF', textDecorationLine: 'line-through' },
  saveBadge: { backgroundColor: '#FEF3C7', paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6 },
  saveText: { fontSize: 11, color: '#B45309', fontWeight: '700' },

  // documents
  docsSection: { marginTop: 14, borderTopWidth: 1, borderTopColor: '#F3F4F6', paddingTop: 12 },
  docsTitle: { fontSize: 13, fontWeight: '700', color: '#374151', marginBottom: 8 },
  docRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginBottom: 6 },
  docDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#7C3AED', marginTop: 5, flexShrink: 0 },
  docText: { flex: 1, fontSize: 13, color: '#374151', lineHeight: 18 },

  // booking details (applicant summary)
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  sectionTitle: { fontSize: 14, fontWeight: '700' },
  applicantRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 5, marginTop: 5, borderTopWidth: StyleSheet.hairlineWidth },
  applicantBody: { flex: 1 },
  applicantService: { fontSize: 12, fontWeight: '600', marginBottom: 2 },
  applicantName: { fontSize: 14, fontWeight: '600' },
  applicantMeta: { fontSize: 12.5, marginTop: 2 },
  applicantWarn: { fontSize: 12.5, marginTop: 4, color: '#B45309', fontWeight: '600' },

  // taxes and fees
  feeRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 },
  feeLabel: { fontSize: 13 },
  feeValue: { fontSize: 13, fontWeight: '600' },
  feeNote: { fontSize: 11.5, marginTop: 8 },
  feeNoticeRow: { flexDirection: 'row', gap: 6, alignItems: 'flex-start', marginTop: 8 },
  feeNoticeText: { flex: 1, fontSize: 12.5, color: '#92400E', lineHeight: 17 },
  problem: {
    flexDirection: 'row', gap: 8, alignItems: 'flex-start', marginHorizontal: 14, marginTop: 12,
    backgroundColor: '#FFFBEB', borderRadius: 12, padding: 12,
  },
  problemText: { flex: 1, fontSize: 13, color: '#92400E', lineHeight: 18 },
});
