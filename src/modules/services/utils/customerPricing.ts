// Parser for the backend's `customer_pricing` object (contract customer_pricing.v1).
// The same object is returned on Home, Home sections, category lists, service details
// (per variant), related/top-picks and campaign rows. This file only validates and
// gates it; amounts are never added, subtracted or rounded in the app.
import type { ServicePricing } from '../types/ServiceHomeTypes';

type Json = Record<string, unknown>;

const isObject = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const str = (value: unknown): string | null => {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
};

const bool = (value: unknown) => value === true || value === 1;

/** A non-negative decimal rupee string such as "1062.00". */
const amount = (value: unknown): string | null => {
  const text = typeof value === 'number' && Number.isFinite(value) ? String(value) : str(value);
  return text && /^\d+(\.\d+)?$/.test(text) ? text : null;
};

const percent = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) && value > 0 && value <= 100 ? value : null;

const count = (value: unknown): number => {
  const n = typeof value === 'string' && value.trim() ? Number(value) : value;
  return typeof n === 'number' && Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
};

const positiveId = (value: unknown): number | null => {
  const n = typeof value === 'string' && value.trim() ? Number(value) : value;
  return typeof n === 'number' && Number.isSafeInteger(n) && n > 0 ? n : null;
};

/** Ordering only (never arithmetic on money): is `a` strictly greater than `b`? */
const greater = (a: string, b: string) => Number(a) > Number(b);

type PricingBase = Pick<
  ServicePricing,
  'variant_id' | 'unavailable_reason' | 'tax_inclusive' | 'gst_rate' | 'has_additional_fees' | 'additional_fee_notice'
>;

/** The enquiry-only shape: no price, no rewards, Enquire Now. */
function enquiryOnlyPricing(base: PricingBase): ServicePricing {
  return {
    ...base,
    pricing_mode: 'enquiry_only',
    enquiry_only: true,
    cta: 'enquire',
    purchasable: false,
    payable: null,
    regular_payable: null,
    offer_payable: null,
    mrp: null,
    compare_at_price: null,
    rp_benefit: null,
    discount_percent: null,
    payable_with_max_redemption: null,
    can_redeem: false,
    max_redeem_coins: 0,
    redemption_conditional: false,
    can_earn: false,
    earn_coins: 0,
  };
}

/** The dashboard's "Show Enquiry" toggle as sent by the API (1, "1" or true). */
export const isShowEnquiryOn = (value: unknown) => value === true || Number(value) === 1;

export type PricingOptions = {
  /**
   * The service's dashboard "Show Enquiry" toggle. A legacy-priced service with it on is
   * shown as enquiry-only (Price on enquiry + Enquire Now), as the dashboard intends, even
   * though its legacy price object still reads "book". Service Master modes are unaffected.
   */
  legacyShowEnquiry?: boolean;
};

export function parseCustomerPricing(value: unknown, options: PricingOptions = {}): ServicePricing | null {
  if (!isObject(value)) return null;
  const rewards = isObject(value.rewards) ? value.rewards : null;
  const base: PricingBase = {
    variant_id: positiveId(value.variant_id),
    unavailable_reason: str(value.unavailable_reason),
    tax_inclusive: value.tax_inclusive !== false,
    gst_rate: amount(value.gst_rate),
    has_additional_fees: bool(value.has_additional_fees),
    additional_fee_notice: str(value.additional_fee_notice),
  };

  const legacyEnquiry = options.legacyShowEnquiry === true && (value.pricing_mode ?? 'legacy') === 'legacy';
  const enquiryOnly =
    bool(value.enquiry_only) || value.pricing_mode === 'enquiry_only' || value.cta === 'enquire' || legacyEnquiry;
  if (enquiryOnly) return enquiryOnlyPricing(base);

  const payable = amount(value.payable);
  // A bookable service without a valid price can't be shown honestly.
  if (!payable) return null;
  const regular = amount(value.regular_payable);

  // customer_pricing.v1 says explicitly whether a live offer applies. Older payloads
  // without has_offer only compare when the backend sent a discount percent.
  const hasOffer = typeof value.has_offer === 'boolean'
    ? value.has_offer
    : percent(value.discount_percent) !== null && regular !== null && regular !== payable;
  const compareCandidate = hasOffer ? amount(value.compare_at_price) ?? regular : null;
  const compareAt = compareCandidate && greater(compareCandidate, payable) ? compareCandidate : null;

  // Wallet capability: v1 nests it under rewards; Home also mirrors can_redeem/can_earn.
  const canRedeem = rewards
    ? bool(rewards.can_redeem) && rewards.redemption_enabled !== false && !bool(rewards.redemption_blocked_by_offer)
    : bool(value.can_redeem);
  const canEarn = rewards
    ? bool(rewards.can_earn) && rewards.earning_enabled !== false
    : bool(value.can_earn);

  const v1: ServicePricing = {
    ...base,
    pricing_mode: value.pricing_mode === 'fixed_price' ? 'fixed_price' : 'legacy',
    enquiry_only: false,
    cta: 'book',
    purchasable: value.purchasable !== false,
    payable,
    regular_payable: regular,
    offer_payable: amount(value.offer_payable),
    mrp: compareAt ?? regular ?? payable,
    compare_at_price: compareAt,
    rp_benefit: null,
    discount_percent: compareAt ? percent(value.discount_percent) : null,
    payable_with_max_redemption: amount(value.payable_with_max_redemption),
    can_redeem: canRedeem,
    max_redeem_coins: canRedeem ? count(rewards?.max_redeem_coins) : 0,
    redemption_conditional: rewards ? bool(rewards.max_redemption_is_conditional) : bool(value.max_redemption_is_conditional),
    can_earn: canEarn,
    earn_coins: canEarn ? count(rewards?.earn_coins ?? value.earn_coins) : 0,
  };

  return isObject(value.price_display) ? applyPriceDisplay(v1, value.price_display) : v1;
}

/**
 * customer_pricing.price_display (§1.5) is the approved display contract, the Service twin of
 * Product's originalPrice / price / rp_price / redeem_coins / rewardCoins. When present it is
 * authoritative for what the customer sees. `configured` is admin setup, never displayed.
 */
function applyPriceDisplay(v1: ServicePricing, pd: Record<string, unknown>): ServicePricing {
  const servicePrice = amount(pd.service_price) ?? v1.payable;
  if (!servicePrice) return v1;
  const mrp = amount(pd.mrp) ?? v1.mrp ?? servicePrice;
  // Strike the MRP only when the backend says so and it really is higher.
  const strike = pd.has_strike_through === true && greater(mrp, servicePrice);

  const rpPrice = pd.rp_available === true ? amount(pd.rp_price) : null;
  // An RP Price equal to or above the service price is no benefit; don't show it.
  const rpAvailable = rpPrice !== null && greater(servicePrice, rpPrice);
  const rpCoins = rpAvailable ? count(pd.rp_redeem_coins) : 0;

  const earnAvailable = pd.earn_available === true && count(pd.earn_coins) > 0;

  return {
    ...v1,
    payable: servicePrice,
    mrp,
    compare_at_price: strike ? mrp : null,
    discount_percent: strike ? percent(pd.discount_percent) : null,
    can_redeem: rpAvailable,
    payable_with_max_redemption: rpAvailable ? rpPrice : null,
    max_redeem_coins: rpCoins,
    rp_benefit: rpAvailable ? amount(pd.rp_benefit) : null,
    redemption_conditional: rpAvailable && pd.rp_requires_wallet_balance !== false,
    unavailable_reason: v1.unavailable_reason,
    can_earn: earnAvailable,
    earn_coins: earnAvailable ? count(pd.earn_coins) : 0,
  };
}

/**
 * customerRp (cart `data.pricing`, checkout preview `summary.rp`): the RP Price of the
 * whole order for this customer's wallet. It is computed server-side for the order as a
 * whole; the app never adds up per-line RP prices.
 */
export type CustomerRp = {
  rpAvailable: boolean;
  /** Payable when rpRedeemCoins are applied (decimal string). */
  rpPrice: string | null;
  rpRedeemCoins: number;
  /** Rupee value of those coins. */
  rpBenefit: string | null;
  payableWithoutRedemption: string | null;
  walletCoins: number;
  /** The wallet holds fewer coins than the services allow. */
  limitedByWallet: boolean;
  unavailableReason: string | null;
};

export function parseCustomerRp(value: unknown): CustomerRp | null {
  if (!isObject(value)) return null;
  const rpPrice = amount(value.rp_price);
  const coins = count(value.rp_redeem_coins);
  const available = value.rp_available === true && rpPrice !== null && coins > 0;
  return {
    rpAvailable: available,
    rpPrice: available ? rpPrice : null,
    rpRedeemCoins: available ? coins : 0,
    rpBenefit: available ? amount(value.rp_benefit) : null,
    payableWithoutRedemption: amount(value.payable_without_redemption),
    walletCoins: count(value.wallet_coins),
    limitedByWallet: available && value.rp_limited_by_wallet === true,
    unavailableReason: available ? null : str(value.rp_unavailable_reason),
  };
}

/**
 * Same rule for a row whose payload lacks the toggle (category lists): `legacyShowEnquiry`
 * comes from another source, e.g. the service catalogue. Non-legacy pricing is unchanged.
 */
export function withLegacyShowEnquiry(pricing: ServicePricing | null, legacyShowEnquiry: boolean): ServicePricing | null {
  if (!pricing || !legacyShowEnquiry || pricing.pricing_mode !== 'legacy') return pricing;
  return enquiryOnlyPricing(pricing);
}
