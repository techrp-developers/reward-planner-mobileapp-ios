// Service Module design system: compact spacing/type tokens and the category
// colour themes. A category's theme follows it through its whole journey
// (category list -> details -> variants -> booking -> review) via
// ServiceThemeProvider; anything outside a provider gets the Service Home theme.
//
// Category -> theme mapping never relies on numeric ids (they differ between
// environments). In order of preference:
//   1. a colour the backend configures for the category (theme_color, primary_color, color)
//   2. the category slug
//   3. keywords in the category name
//   4. the Service Home theme (consistent fallback for any new category)
import React, { useContext, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';

import { getAllServiceCategories } from '../api/ServiceAPI';
import { useAppTheme } from '../../../theme/ThemeContext';
import { ThemeDescriptorContext } from './categoryContext';

/* ── Tokens ──────────────────────────────────────────────────────────── */

export const SERVICE_SPACE = {
  /** Screen horizontal padding. */
  page: 16,
  /** Between home / details sections. */
  section: 18,
  /** Between cards in a list or grid. */
  card: 10,
  /** Inside a card. */
  cardPad: 12,
} as const;

export const SERVICE_RADIUS = { card: 16, small: 12, button: 12, pill: 999 } as const;

export const SERVICE_TYPE = {
  pageTitle: 21,
  sectionTitle: 17,
  serviceTitle: 15,
  cardTitle: 13.5,
  body: 13.5,
  support: 12.5,
  price: 19,
  badge: 11.5,
} as const;

/** Minimum touch target for icon buttons. */
export const SERVICE_TOUCH = 44;

/* ── Colour helpers ──────────────────────────────────────────────────── */

type Rgb = [number, number, number];

const parseHex = (hex: string): Rgb | null => {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(hex || '').trim());
  if (!m) return null;
  const h = m[1].length === 3 ? m[1].split('').map(c => c + c).join('') : m[1];
  return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)) as Rgb;
};

const toHex = (rgb: Rgb) => `#${rgb.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('').toUpperCase()}`;

/** `t` of the way from a to b. */
export const mixColor = (a: string, b: string, t: number): string => {
  const x = parseHex(a);
  const y = parseHex(b);
  if (!x || !y) return a;
  return toHex([0, 1, 2].map(i => x[i] * (1 - t) + y[i] * t) as Rgb);
};

const luminance = (hex: string) => {
  const rgb = parseHex(hex);
  if (!rgb) return 0;
  const ch = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * ch(rgb[0]) + 0.7152 * ch(rgb[1]) + 0.0722 * ch(rgb[2]);
};

export const contrastRatio = (a: string, b: string) => {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
};

/** Moves `color` toward `toward` until it reaches `ratio` against `against` (WCAG AA by default). */
const withContrast = (color: string, against: string, toward: string, ratio = 4.5) => {
  let out = color;
  for (let step = 1; step <= 12 && contrastRatio(out, against) < ratio; step++) {
    out = mixColor(color, toward, step * 0.07);
  }
  return out;
};

/* ── Category themes ─────────────────────────────────────────────────── */

export type ServiceThemeKey =
  | 'home'
  | 'government'
  | 'insurance'
  | 'tax'
  | 'legal'
  | 'loans'
  | 'cleaning'
  | 'laundry'
  | 'business'
  | 'bundles'
  | 'custom';

type Seed = { primary: string; background: string; gradient: [string, string] };

/** The agreed colour direction for each category family. */
export const SERVICE_THEME_SEEDS: Record<Exclude<ServiceThemeKey, 'custom'>, Seed> = {
  home: { primary: '#7045DB', background: '#F3EFFF', gradient: ['#EEE7FF', '#FFFFFF'] },
  government: { primary: '#C45B12', background: '#FFF0E1', gradient: ['#FFE4C9', '#FFFAF5'] },
  insurance: { primary: '#7040CE', background: '#EEE8FF', gradient: ['#E4D9FF', '#FAF8FF'] },
  tax: { primary: '#AC315F', background: '#FCE6EF', gradient: ['#FAD8E8', '#FFFAFC'] },
  legal: { primary: '#345FCC', background: '#E5EFFF', gradient: ['#DCE9FF', '#F8FAFF'] },
  loans: { primary: '#996000', background: '#FFF4C9', gradient: ['#FFEDAE', '#FFFCF2'] },
  cleaning: { primary: '#087E76', background: '#E1F7F2', gradient: ['#D8F5EF', '#F8FFFD'] },
  laundry: { primary: '#1672B8', background: '#E3F4FF', gradient: ['#D9EFFF', '#F8FCFF'] },
  business: { primary: '#237A45', background: '#E7F6EB', gradient: ['#DDF5E4', '#FAFFFB'] },
  bundles: { primary: '#8B3FC0', background: '#F5E7FF', gradient: ['#EDD9FF', '#FCF8FF'] },
};

/** Checked in order: more specific families first (laundry before cleaning). */
const NAME_RULES: Array<[Exclude<ServiceThemeKey, 'custom' | 'home'>, RegExp]> = [
  ['bundles', /\b(bundles?|packages?|packs?|combos?)\b/],
  ['laundry', /laundry|dry[\s-]?clean|ironing|\bwash/],
  ['cleaning', /clean|restor|pest|saniti[sz]/],
  ['insurance', /insur|\bpolic(y|ies)\b|top[\s-]?up|accident cover/],
  ['tax', /\btax|\bitr\b|income[\s-]?tax/],
  ['legal', /legal|\blaw\b|lawyer|advocate|notar|affidavit|court/],
  ['loans', /\bloans?\b|financ|credit|mutual[\s-]?fund|invest|\bemi\b/],
  ['business', /business|company|msme|udyam|trademark|startup|\bgst\b/],
  ['government', /gov(ernmen)?t|document|aadha?ar|\bpan\b|passport|certificate|licen[cs]e|\bmseb\b|electricity|ration/],
];

/** What we know about a category; any field may be missing. */
export type CategoryDescriptor = {
  name?: string | null;
  slug?: string | null;
  /** Backend-configured accent, preferred over every other rule. */
  color?: string | null;
  /** Force a family, e.g. 'bundles' for bundle screens. */
  key?: ServiceThemeKey | null;
} | null | undefined;

/** Theme family for a category (no colours yet). */
export function resolveServiceThemeKey(category: CategoryDescriptor): ServiceThemeKey {
  if (!category) return 'home';
  if (category.key) return category.key;
  if (category.color && parseHex(category.color)) return 'custom';
  for (const source of [category.slug, category.name]) {
    const text = String(source ?? '').toLowerCase().replace(/[_-]+/g, ' ');
    if (!text.trim()) continue;
    const hit = NAME_RULES.find(([, pattern]) => pattern.test(text));
    if (hit) return hit[0];
  }
  return 'home';
}

export interface ServiceCategoryTheme {
  key: ServiceThemeKey;
  isDark: boolean;
  /** Accent for icons, links, radio buttons and borders. */
  primary: string;
  /** Accent that passes 4.5:1 as text on the page and on `background`. */
  accentText: string;
  /** Light page / panel tint. */
  background: string;
  /** Secondary, lighter tint (alternating rows, inner panels). */
  backgroundAlt: string;
  headerGradient: [string, string];
  iconBg: string;
  selectedBg: string;
  selectedBorder: string;
  /** Soft tinted border for cards on the tinted page. */
  border: string;
  button: string;
  buttonText: string;
  badgeBg: string;
  badgeText: string;
  /** Section highlight (e.g. the selected variant summary). */
  highlight: string;
  /* Named roles for booking / checkout components (derived from the above). */
  /** Soft tint behind selected rows, info panels and the final payable row. */
  primarySoft: string;
  /** Stronger tinted border for selected controls. */
  primaryBorder: string;
  selectedBackground: string;
  selectedText: string;
  iconBackground: string;
  iconColor: string;
  sectionBackground: string;
  actionBackground: string;
  actionText: string;
  progressActive: string;
  progressCompleted: string;
  progressPending: string;
}

type BaseTheme = Omit<ServiceCategoryTheme, 'primarySoft' | 'primaryBorder' | 'selectedBackground' | 'selectedText' | 'iconBackground' | 'iconColor' | 'sectionBackground' | 'actionBackground' | 'actionText' | 'progressActive' | 'progressCompleted' | 'progressPending'>;

function withRoles(base: BaseTheme, seedPrimary: string): ServiceCategoryTheme {
  return {
    ...base,
    primarySoft: base.isDark ? base.highlight : mixColor(seedPrimary, '#FFFFFF', 0.9),
    primaryBorder: base.isDark ? base.border : mixColor(seedPrimary, '#FFFFFF', 0.55),
    selectedBackground: base.selectedBg,
    selectedText: base.accentText,
    iconBackground: base.iconBg,
    iconColor: base.accentText,
    sectionBackground: base.backgroundAlt,
    actionBackground: base.button,
    actionText: base.buttonText,
    progressActive: base.button,
    progressCompleted: base.button,
    progressPending: base.isDark ? '#5B5B66' : '#C9CDD6',
  };
}

const DARK_PAGE = '#09090B';
const DARK_SURFACE = '#26262B';

function buildTheme(key: ServiceThemeKey, seed: Seed, isDark: boolean): ServiceCategoryTheme {
  return withRoles(buildBaseTheme(key, seed, isDark), seed.primary);
}

function buildBaseTheme(key: ServiceThemeKey, seed: Seed, isDark: boolean): BaseTheme {
  if (!isDark) {
    const accentText = withContrast(seed.primary, seed.background, '#000000');
    const button = withContrast(seed.primary, '#FFFFFF', '#000000');
    const badgeBg = mixColor(seed.primary, '#FFFFFF', 0.86);
    return {
      key,
      isDark,
      primary: seed.primary,
      accentText,
      background: seed.background,
      backgroundAlt: mixColor(seed.background, '#FFFFFF', 0.55),
      headerGradient: seed.gradient,
      iconBg: seed.background,
      selectedBg: mixColor(seed.primary, '#FFFFFF', 0.92),
      selectedBorder: seed.primary,
      border: mixColor(seed.primary, '#FFFFFF', 0.8),
      button,
      buttonText: '#FFFFFF',
      badgeBg,
      badgeText: withContrast(seed.primary, badgeBg, '#000000'),
      highlight: mixColor(seed.primary, '#FFFFFF', 0.94),
    };
  }
  const bright = mixColor(seed.primary, '#FFFFFF', 0.38);
  const badgeBg = mixColor(seed.primary, DARK_SURFACE, 0.7);
  return {
    key,
    isDark,
    primary: bright,
    accentText: withContrast(bright, DARK_SURFACE, '#FFFFFF'),
    background: mixColor(seed.primary, DARK_PAGE, 0.86),
    backgroundAlt: mixColor(seed.primary, DARK_SURFACE, 0.9),
    headerGradient: [mixColor(seed.primary, DARK_PAGE, 0.72), DARK_PAGE],
    iconBg: mixColor(seed.primary, DARK_SURFACE, 0.78),
    selectedBg: mixColor(seed.primary, DARK_SURFACE, 0.8),
    selectedBorder: bright,
    border: mixColor(seed.primary, DARK_SURFACE, 0.6),
    button: withContrast(seed.primary, '#FFFFFF', '#000000'),
    buttonText: '#FFFFFF',
    badgeBg,
    badgeText: withContrast(bright, badgeBg, '#FFFFFF'),
    highlight: mixColor(seed.primary, DARK_SURFACE, 0.86),
  };
}

const seedFromColor = (primary: string): Seed => ({
  primary,
  background: mixColor(primary, '#FFFFFF', 0.9),
  gradient: [mixColor(primary, '#FFFFFF', 0.84), mixColor(primary, '#FFFFFF', 0.97)],
});

const themeCache = new Map<string, ServiceCategoryTheme>();

/** Full theme for a category in the given colour scheme (memoised). */
export function getServiceCategoryTheme(category: CategoryDescriptor, isDark: boolean): ServiceCategoryTheme {
  const key = resolveServiceThemeKey(category);
  const color = key === 'custom' ? String(category?.color).toUpperCase() : '';
  const cacheKey = `${key}:${color}:${isDark ? 'd' : 'l'}`;
  const hit = themeCache.get(cacheKey);
  if (hit) return hit;
  const seed = key === 'custom' ? seedFromColor(color) : SERVICE_THEME_SEEDS[key];
  const theme = buildTheme(key, seed, isDark);
  themeCache.set(cacheKey, theme);
  return theme;
}

/** Reads the backend colour fields a category may carry (none are required). */
export function categoryDescriptorFrom(raw: unknown): Exclude<CategoryDescriptor, null | undefined> {
  const c = (raw ?? {}) as Record<string, unknown>;
  const color = [c.theme_color, c.primary_color, c.color].find(v => typeof v === 'string' && parseHex(v as string));
  return {
    name: typeof c.name === 'string' ? c.name : typeof c.category_name === 'string' ? c.category_name : null,
    slug: typeof c.slug === 'string' ? c.slug : null,
    color: (color as string | undefined) ?? null,
  };
}

/* ── Categories lookup (shared with the Explore grid) ────────────────── */

export const SERVICE_CATEGORIES_QUERY_KEY = ['services', 'categories'] as const;
export const SERVICE_CATEGORIES_STALE_TIME = 10 * 60 * 1000;

export const fetchServiceCategories = async () => {
  const data = await getAllServiceCategories();
  return Array.isArray(data) ? data : [];
};

/**
 * Descriptor for a category id, from the cached category list. Only fetches when
 * the caller has no name for the category.
 */
export function useCategoryDescriptor(categoryId?: number | null, known?: CategoryDescriptor): CategoryDescriptor {
  const id = Number(categoryId || 0);
  const needsLookup = id > 0 && !known?.name && !known?.slug && !known?.color && !known?.key;
  const { data } = useQuery({
    queryKey: SERVICE_CATEGORIES_QUERY_KEY,
    queryFn: fetchServiceCategories,
    staleTime: SERVICE_CATEGORIES_STALE_TIME,
    gcTime: 30 * 60 * 1000,
    enabled: needsLookup,
  });
  return useMemo(() => {
    if (!needsLookup) return known;
    const match = (data ?? []).find((c: any) => Number(c?.id) === id);
    return match ? categoryDescriptorFrom(match) : known;
  }, [data, id, known, needsLookup]);
}

/* ── Context ─────────────────────────────────────────────────────────── */

// ThemeDescriptorContext lives in ./categoryContext (shared with useServicesTheme).

/** Gives every service component below it this category's colours. */
export function ServiceThemeProvider({ category, children }: { category: CategoryDescriptor; children: React.ReactNode }) {
  return <ThemeDescriptorContext.Provider value={category}>{children}</ThemeDescriptorContext.Provider>;
}

/** The current category theme (Service Home theme outside any provider). */
export function useCategoryTheme(): ServiceCategoryTheme {
  const descriptor = useContext(ThemeDescriptorContext) as CategoryDescriptor;
  const { isDark } = useAppTheme();
  return getServiceCategoryTheme(descriptor, isDark);
}

/** Theme for a specific category, e.g. one tile in a grid. */
export function useThemeFor(category: CategoryDescriptor): ServiceCategoryTheme {
  const { isDark } = useAppTheme();
  return getServiceCategoryTheme(category, isDark);
}
