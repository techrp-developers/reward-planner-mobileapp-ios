// Turns the untrusted `layout` JSON into typed sections. Anything malformed is
// dropped at the smallest possible unit (an item, then a section) so one bad
// entry never hides the rest of the screen.
import type { CmsEntry } from '../types/ServiceHomeTypes';
import { parseCustomerPricing } from './customerPricing';
import { isApprovedHttpsUrl } from '../../common/utils/approvedUrl';
import {
  SUPPORTED_LAYOUT_SCHEMA_VERSION,
  type BundlePricing,
  type CmsRenderer,
  type GradientBackground,
  type HomeBannerItem,
  type HomeBundleItem,
  type HomeCategoryItem,
  type HomeDestination,
  type HomeRenderer,
  type HomeSection,
  type HomeServiceItem,
  type SeeAll,
  type ServiceHomeLayout,
  type ServicePricing,
} from '../types/ServiceHomeTypes';

type Json = Record<string, unknown>;

const isObject = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const str = (value: unknown): string | null => {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
};

const id = (value: unknown): number | null => {
  const n = typeof value === 'string' && value.trim() ? Number(value) : value;
  return typeof n === 'number' && Number.isSafeInteger(n) && n > 0 ? n : null;
};

const bool = (value: unknown) => value === true || value === 1;

/** A non-negative decimal rupee string such as "1062.00". */
const amount = (value: unknown): string | null => {
  const text = typeof value === 'number' && Number.isFinite(value) ? String(value) : str(value);
  return text && /^\d+(\.\d+)?$/.test(text) ? text : null;
};

const percent = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) && value > 0 && value <= 100 ? value : null;

const HEX_COLOR = /^#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const color = (value: unknown): string | null => {
  const text = str(value);
  return text && HEX_COLOR.test(text) ? text : null;
};

const httpUrl = (value: unknown): string | null => {
  const text = str(value);
  return text && /^https?:\/\/\S+$/i.test(text) ? text : null;
};

/** "16:7" → 2.2857…; also accepts a plain positive number. */
export const parseAspectRatio = (value: unknown): number | null => {
  if (typeof value === 'number') return Number.isFinite(value) && value > 0 ? value : null;
  const match = typeof value === 'string' ? /^\s*(\d+(?:\.\d+)?)\s*:\s*(\d+(?:\.\d+)?)\s*$/.exec(value) : null;
  if (!match) return null;
  const ratio = Number(match[1]) / Number(match[2]);
  return Number.isFinite(ratio) && ratio > 0 ? ratio : null;
};

const SECTION_KEY = /^[a-z0-9_]{1,64}$/;

export function parseDestination(value: unknown): HomeDestination | null {
  if (!isObject(value)) return null;
  switch (value.type) {
    case 'service': {
      const serviceId = id(value.service_id);
      if (!serviceId) return null;
      const categoryId = id(value.category_id);
      return categoryId
        ? { type: 'service', service_id: serviceId, category_id: categoryId }
        : { type: 'service', service_id: serviceId };
    }
    case 'variant': {
      const serviceId = id(value.service_id);
      const variantId = id(value.variant_id);
      return serviceId && variantId ? { type: 'variant', service_id: serviceId, variant_id: variantId } : null;
    }
    case 'enquiry': {
      const serviceId = id(value.service_id);
      if (!serviceId) return null;
      const variantId = id(value.variant_id);
      return variantId
        ? { type: 'enquiry', service_id: serviceId, variant_id: variantId }
        : { type: 'enquiry', service_id: serviceId };
    }
    case 'service_category': {
      const categoryId = id(value.category_id);
      if (!categoryId) return null;
      const display = value.display_type;
      const displayType = display === 'direct' || display === 'content' ? display : 'list';
      return { type: 'service_category', category_id: categoryId, display_type: displayType };
    }
    case 'services': {
      const ids = Array.isArray(value.service_ids)
        ? value.service_ids.map(id).filter((n): n is number => n !== null)
        : [];
      return ids.length ? { type: 'services', service_ids: Array.from(new Set(ids)) } : null;
    }
    case 'bundle': {
      const bundleId = id(value.bundle_id);
      return bundleId ? { type: 'bundle', bundle_id: bundleId } : null;
    }
    case 'campaign': {
      const campaignId = id(value.campaign_id);
      return campaignId ? { type: 'campaign', campaign_id: campaignId } : null;
    }
    case 'external_url': {
      // Same approved-host policy the app applies before opening any server-supplied link.
      const url = str(value.url);
      return url && isApprovedHttpsUrl(url) ? { type: 'external_url', url } : null;
    }
    case 'section': {
      const key = str(value.section_key);
      return key && SECTION_KEY.test(key) ? { type: 'section', section_key: key } : null;
    }
    default:
      return null;
  }
}

function parseSeeAll(value: unknown): SeeAll {
  if (!isObject(value) || value.enabled !== true) return { enabled: false };
  // An invalid destination switches See All off rather than guessing a target.
  const destination = parseDestination(value.destination);
  if (!destination) return { enabled: false };
  const total = typeof value.total_items === 'number' && value.total_items >= 0 ? value.total_items : 0;
  return { enabled: true, total_items: total, destination };
}

/** Home items carry the same customer_pricing.v1 object as every other surface. */
export function parseServicePricing(value: unknown): ServicePricing | null {
  return parseCustomerPricing(value);
}

/** Names of the services in a bundle (strings or {name|title|service_name}); at most 6. */
function bundleServiceNames(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map(entry => (typeof entry === 'string' ? str(entry) : isObject(entry) ? str(entry.name) ?? str(entry.title) ?? str(entry.service_name) : null))
    .filter((name): name is string => Boolean(name))
    .slice(0, 6);
}

function parseBundlePricing(value: unknown): BundlePricing | null {
  if (!isObject(value)) return null;
  if (bool(value.enquiry_only)) {
    return { enquiry_only: true, from_price: null, price_basis: null, discount_percent: null, is_offer: false };
  }
  const fromPrice = amount(value.from_price);
  if (!fromPrice) return null;
  const basis = value.price_basis;
  return {
    enquiry_only: false,
    from_price: fromPrice,
    price_basis: basis === 'fixed_bundle' || basis === 'all_services_selected' ? basis : null,
    discount_percent: percent(value.discount_percent),
    is_offer: bool(value.is_offer),
    individual_total: amount(value.individual_total),
  };
}

function parseGradient(value: unknown): GradientBackground | null {
  if (!isObject(value) || value.type !== 'gradient') return null;
  const from = color(value.from);
  const to = color(value.to);
  return from && to ? { type: 'gradient', from, to } : null;
}

function parseBannerItem(raw: Json): HomeBannerItem | null {
  const bannerId = id(raw.banner_id);
  const imageUrl = httpUrl(raw.image_url);
  if (!bannerId || !imageUrl) return null;
  return {
    item_type: 'banner',
    key: `banner-${bannerId}`,
    banner_id: bannerId,
    title: str(raw.title) ?? '',
    subtitle: str(raw.subtitle),
    cta_label: str(raw.cta_label),
    text_in_artwork: raw.text_in_artwork !== false,
    image_url: imageUrl,
    navigation: parseDestination(raw.navigation),
  };
}

function parseCategoryItem(raw: Json, index: number): HomeCategoryItem | null {
  const title = str(raw.title);
  const navigation = parseDestination(raw.navigation);
  if (!title || !navigation) return null;
  const categoryId = id(raw.category_id);
  return {
    item_type: raw.item_type === 'service' ? 'service' : 'category',
    key: categoryId ? `category-${categoryId}` : `${navigation.type}-${index}`,
    category_id: categoryId,
    title,
    subtitle: str(raw.subtitle),
    icon_url: httpUrl(raw.icon_url),
    background_color: color(raw.background_color),
    navigation,
  };
}

function parseServiceItem(raw: Json): HomeServiceItem | null {
  const serviceId = id(raw.service_id);
  const title = str(raw.title) ?? str(raw.service_name);
  const pricing = parseServicePricing(raw.pricing);
  // The backend validates every destination; one that doesn't parse is
  // unavailable, so the item is omitted rather than pointed somewhere else.
  const navigation = parseDestination(raw.navigation);
  if (!serviceId || !title || !pricing || !navigation) return null;
  const variantId = id(raw.variant_id);
  return {
    item_type: raw.item_type === 'variant' ? 'variant' : 'service',
    key: `service-${serviceId}-${variantId ?? 0}`,
    service_id: serviceId,
    variant_id: variantId,
    title,
    subtitle: str(raw.subtitle),
    image_url: httpUrl(raw.image_url),
    background_color: color(raw.background_color),
    background: parseGradient(raw.background),
    cta_label: str(raw.cta_label),
    rating: typeof raw.rating === 'number' && raw.rating >= 0 && raw.rating <= 5 ? raw.rating : null,
    pricing,
    navigation,
  };
}

function parseBundleItem(raw: Json): HomeBundleItem | null {
  const bundleId = id(raw.bundle_id);
  const title = str(raw.title);
  const pricing = parseBundlePricing(raw.pricing);
  const navigation = parseDestination(raw.navigation);
  if (!bundleId || !title || !pricing || !navigation) return null;
  const type = raw.bundle_type;
  return {
    item_type: 'bundle',
    key: `bundle-${bundleId}`,
    bundle_id: bundleId,
    bundle_type: type === 'fixed' || type === 'custom' || type === 'enquiry' ? type : null,
    title,
    subtitle: str(raw.subtitle),
    label: str(raw.label),
    image_url: httpUrl(raw.image_url),
    background_color: color(raw.background_color),
    cta_label: str(raw.cta_label),
    service_count: id(raw.service_count),
    services: bundleServiceNames(raw.services),
    pricing,
    navigation,
  };
}

/** Parses an item list, dropping malformed entries and duplicate keys. */
function parseItems<T extends { key: string }>(raw: unknown, parse: (item: Json, index: number) => T | null): T[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const items: T[] = [];
  raw.forEach((entry, index) => {
    if (!isObject(entry)) return;
    let item: T | null = null;
    try {
      item = parse(entry, index);
    } catch {
      item = null;
    }
    if (!item || seen.has(item.key)) return;
    seen.add(item.key);
    items.push(item);
  });
  return items;
}

const CMS_RENDERERS: ReadonlySet<string> = new Set<CmsRenderer>([
  'promotional_banner',
  'brand_promotional_banner',
  'offers_banner',
]);

const KNOWN_RENDERERS: ReadonlySet<string> = new Set<HomeRenderer>([
  'banner_carousel',
  'category_grid',
  'quick_picks_grid',
  'service_offer_cards',
  'service_carousel',
  'bundle_horizontal_cards',
  'promotional_banner',
  'brand_promotional_banner',
  'offers_banner',
]);

/** `featured_services` belongs to the service details screen, never the home list. */
const EXCLUDED_SECTION_KEYS = new Set(['featured_services']);

function parseCmsEntry(value: unknown): CmsEntry | null {
  if (!isObject(value)) return null;
  if (value.content_type !== 'image' && value.content_type !== 'color') return null;
  if (value.status === 'expired' || value.status === 'draft') return null;
  return value as unknown as CmsEntry;
}

export function parseHomeSection(raw: unknown): HomeSection | null {
  if (!isObject(raw)) return null;
  const sectionKey = str(raw.section_key);
  const renderer = str(raw.renderer);
  if (!sectionKey || !SECTION_KEY.test(sectionKey) || EXCLUDED_SECTION_KEYS.has(sectionKey)) return null;
  // Unknown renderers are skipped so future section types never crash older builds.
  if (!renderer || !KNOWN_RENDERERS.has(renderer)) return null;

  const columns = typeof raw.columns === 'number' && raw.columns >= 1 && raw.columns <= 4
    ? Math.floor(raw.columns)
    : null;
  const base = {
    section_key: sectionKey,
    title: str(raw.title) ?? '',
    subtitle: str(raw.subtitle),
    columns,
    aspect_ratio: parseAspectRatio(raw.aspect_ratio),
    see_all: parseSeeAll(raw.see_all),
  };

  if (CMS_RENDERERS.has(renderer)) {
    const content = parseCmsEntry(raw.content);
    if (!content) return null;
    return { ...base, renderer: renderer as CmsRenderer, cms_zone: str(raw.cms_zone), content };
  }

  let section: HomeSection;
  switch (renderer as Exclude<HomeRenderer, CmsRenderer>) {
    case 'banner_carousel':
      section = { ...base, renderer: 'banner_carousel', items: parseItems(raw.items, parseBannerItem) };
      break;
    case 'category_grid':
      section = { ...base, renderer: 'category_grid', items: parseItems(raw.items, parseCategoryItem) };
      break;
    case 'quick_picks_grid':
    case 'service_offer_cards':
    case 'service_carousel':
      section = {
        ...base,
        renderer: renderer as 'quick_picks_grid' | 'service_offer_cards' | 'service_carousel',
        items: parseItems(raw.items, parseServiceItem),
      };
      break;
    case 'bundle_horizontal_cards':
      section = { ...base, renderer: 'bundle_horizontal_cards', items: parseItems(raw.items, parseBundleItem) };
      break;
  }
  // Empty sections render nothing and reserve no space.
  return section.items.length ? section : null;
}

/**
 * Returns the layout when it is usable, or null to tell the caller to keep the
 * legacy screen. A valid layout with zero sections is still a layout: the
 * manager hid everything on purpose.
 */
export function parseServiceHomeLayout(raw: unknown): ServiceHomeLayout | null {
  if (!isObject(raw) || raw.schema_version !== SUPPORTED_LAYOUT_SCHEMA_VERSION) return null;
  if (!Array.isArray(raw.sections)) return null;

  const seen = new Set<string>();
  const sections: HomeSection[] = [];
  for (const entry of raw.sections) {
    let section: HomeSection | null = null;
    try {
      section = parseHomeSection(entry);
    } catch {
      section = null;
    }
    if (!section || seen.has(section.section_key)) continue;
    seen.add(section.section_key);
    sections.push(section);
  }

  return {
    schema_version: SUPPORTED_LAYOUT_SCHEMA_VERSION,
    version: typeof raw.version === 'number' ? raw.version : 0,
    published_at: str(raw.published_at),
    sections,
  };
}
