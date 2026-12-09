// Contract for the dynamic Service Home layout (`layout` on GET /v1/service/home).
// Source: backend handoff docs/service-home-mobile-integration.md (2026-12-02).
// Amounts are decimal rupee strings from the Service Master pricing engine:
// format them for display, never do arithmetic on them.
import type { CmsZoneEntry } from '../../common/cms/cmsContentApi';
import type { ServiceSection } from '../navigation/type';

export const SUPPORTED_LAYOUT_SCHEMA_VERSION = 1;

export type HomeRenderer =
  | 'banner_carousel'
  | 'category_grid'
  | 'quick_picks_grid'
  | 'service_offer_cards'
  | 'service_carousel'
  | 'bundle_horizontal_cards'
  | 'promotional_banner'
  | 'brand_promotional_banner'
  | 'offers_banner';

export type CmsRenderer = Extract<
  HomeRenderer,
  'promotional_banner' | 'brand_promotional_banner' | 'offers_banner'
>;

export type HomeDestination =
  | { type: 'service'; service_id: number; category_id?: number }
  | { type: 'variant'; service_id: number; variant_id: number }
  | { type: 'enquiry'; service_id: number; variant_id?: number }
  | { type: 'service_category'; category_id: number; display_type: 'list' | 'content' | 'direct' }
  | { type: 'services'; service_ids: number[] }
  | { type: 'bundle'; bundle_id: number }
  | { type: 'campaign'; campaign_id: number }
  | { type: 'external_url'; url: string }
  | { type: 'section'; section_key: string };

export type SeeAll =
  | { enabled: false }
  | { enabled: true; total_items: number; destination: HomeDestination };

/**
 * Parsed `customer_pricing` (contract customer_pricing.v1) — the one pricing object the
 * backend returns on Home, Home sections, category, details, related and campaign rows.
 * Amounts are the backend's 2-decimal rupee strings; the app never recalculates them.
 */
export interface ServicePricing {
  pricing_mode: 'legacy' | 'fixed_price' | 'enquiry_only';
  enquiry_only: boolean;
  cta: 'book' | 'enquire';
  /** Show Add to Cart / Book only when true (absent on older payloads: treated as true). */
  purchasable: boolean;
  unavailable_reason: string | null;
  variant_id: number | null;
  /** What the customer pays before coins, GST included. Absent for enquiry-only. */
  payable: string | null;
  regular_payable: string | null;
  offer_payable: string | null;
  /**
   * Approved MRP (price_display.mrp). Today mrp_source is "regular_price", so it equals the
   * regular payable; it is struck through only with a live offer (has_strike_through).
   */
  mrp: string | null;
  /** Strike-through amount; set only while a live, comparable offer applies. */
  compare_at_price: string | null;
  /** Rupee value of the coins behind the RP Price (price_display.rp_benefit). */
  rp_benefit: string | null;
  /** Set only when the offer and regular prices are comparable. */
  discount_percent: number | null;
  payable_with_max_redemption: string | null;
  /** Redemption is enabled for services and allowed for this variant right now. */
  can_redeem: boolean;
  /** Coins applied to reach payable_with_max_redemption (0 when unknown). */
  max_redeem_coins: number;
  /** RP Price depends on the customer's wallet balance. */
  redemption_conditional: boolean;
  /** Earning is enabled for services and configured for this variant right now. */
  can_earn: boolean;
  earn_coins: number;
  tax_inclusive: boolean;
  gst_rate: string | null;
  has_additional_fees: boolean;
  additional_fee_notice: string | null;
}

export interface BundlePricing {
  enquiry_only: boolean;
  from_price: string | null;
  price_basis: 'all_services_selected' | 'fixed_bundle' | null;
  discount_percent: number | null;
  is_offer: boolean;
  /** Sum of the services bought separately, when the backend sends it (never computed here). */
  individual_total?: string | null;
}

export interface GradientBackground {
  type: 'gradient';
  from: string;
  to: string;
}

export interface HomeBannerItem {
  item_type: 'banner';
  key: string;
  banner_id: number;
  title: string;
  subtitle: string | null;
  cta_label: string | null;
  text_in_artwork: boolean;
  image_url: string;
  navigation: HomeDestination | null;
}

export interface HomeCategoryItem {
  item_type: 'category' | 'service';
  key: string;
  category_id: number | null;
  title: string;
  /** Optional short line under the name (e.g. "Buy · renew · claim"); not in schema v1 yet. */
  subtitle: string | null;
  icon_url: string | null;
  background_color: string | null;
  navigation: HomeDestination | null;
}

export interface HomeServiceItem {
  item_type: 'service' | 'variant';
  key: string;
  service_id: number;
  variant_id: number | null;
  title: string;
  subtitle: string | null;
  image_url: string | null;
  background_color: string | null;
  background: GradientBackground | null;
  cta_label: string | null;
  rating: number | null;
  pricing: ServicePricing;
  navigation: HomeDestination | null;
}

export interface HomeBundleItem {
  item_type: 'bundle';
  key: string;
  bundle_id: number;
  bundle_type: 'fixed' | 'custom' | 'enquiry' | null;
  title: string;
  subtitle: string | null;
  label: string | null;
  image_url: string | null;
  background_color: string | null;
  cta_label: string | null;
  /** Number of services in the pack, when sent. */
  service_count?: number | null;
  /** Names of included services, when sent (shown as chips). */
  services?: string[];
  pricing: BundlePricing;
  navigation: HomeDestination | null;
}

export type HomeItem = HomeBannerItem | HomeCategoryItem | HomeServiceItem | HomeBundleItem;

export type CmsEntry = CmsZoneEntry;

interface SectionBase {
  section_key: string;
  title: string;
  subtitle: string | null;
  columns: number | null;
  /** Width / height, parsed from the "16:7" style hint. */
  aspect_ratio: number | null;
  see_all: SeeAll;
}

export type HomeSection =
  | (SectionBase & { renderer: 'banner_carousel'; items: HomeBannerItem[] })
  | (SectionBase & { renderer: 'category_grid'; items: HomeCategoryItem[] })
  | (SectionBase & {
      renderer: 'quick_picks_grid' | 'service_offer_cards' | 'service_carousel';
      items: HomeServiceItem[];
    })
  | (SectionBase & { renderer: 'bundle_horizontal_cards'; items: HomeBundleItem[] })
  | (SectionBase & { renderer: CmsRenderer; cms_zone: string | null; content: CmsEntry });

/** The section shape drawn by renderer R (narrowed to R where a member covers several). */
export type SectionOf<R extends HomeRenderer> = HomeSection extends infer S
  ? S extends { renderer: infer Covered }
    ? R extends Covered
      ? S & { renderer: R }
      : never
    : never
  : never;

export interface ServiceHomeLayout {
  schema_version: 1;
  version: number;
  published_at: string | null;
  sections: HomeSection[];
}

export interface ServiceHomeResponse {
  success: boolean;
  /** Legacy section list, still read by the hard-coded fallback screen. */
  data?: ServiceSection[];
  /** Raw, unvalidated layout. Read it through parseServiceHomeLayout. */
  layout?: unknown;
  message?: string;
}

export interface ServiceHomeSectionResponse {
  success: boolean;
  data?: unknown;
  message?: string;
}
