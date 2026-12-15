// Turns /service/details/:id (normalized) into the sections the Service Details
// page renders, each exactly once. Nothing here invents content: a section with
// no published data comes back empty and is not shown.
import type { FAQItem, NormalizedServiceData, NormalizedVariant } from '../types/ServiceTypes';
import type { BookingDocumentPreview } from '../types/ServiceBookingTypes';
import { formatInr } from './formatInr';
import { getServicePriceDisplay } from './servicePriceDisplay';

/** Lower-cased, whitespace-collapsed, punctuation-free text for duplicate checks. */
export const normalizeText = (value: unknown) =>
  String(value ?? '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

/** Keeps the first of each exact (normalized) duplicate, in order. */
export function uniqueText(list: Array<string | null | undefined>): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of list) {
    const text = String(item ?? '').trim();
    const key = normalizeText(text);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(text);
  }
  return out;
}

/** "Default" variants are named by their title; named plans keep both. */
export function variantLabel(variant: Pick<NormalizedVariant, 'variant_name' | 'title'>): { label: string; planTitle: string | null } {
  const name = variant.variant_name.trim();
  const title = variant.title.trim();
  if (!name || name.toLowerCase() === 'default') return { label: title || 'Standard', planTitle: null };
  return { label: name, planTitle: title && normalizeText(title) !== normalizeText(name) ? title : null };
}

export interface VariantPrice {
  /** Formatted amount the customer pays (offer price while an offer is live). */
  price: string | null;
  /** Struck-through comparison, only while the API reports a live offer. */
  regular: string | null;
}

/**
 * Price from the details API. original_price is a listing column, not an offer,
 * so it is never shown as a strike-through on its own.
 */
export function variantPrice(variant: Pick<NormalizedVariant, 'price' | 'offerPrice' | 'regularPrice'> & { pricing?: NormalizedVariant['pricing'] }): VariantPrice {
  // customer_pricing.v1 is authoritative when present (same engine as checkout).
  if (variant.pricing) {
    const display = getServicePriceDisplay(variant.pricing);
    return display?.kind === 'price' ? { price: display.payable, regular: display.regular } : { price: null, regular: null };
  }
  const current = variant.offerPrice ?? variant.price;
  const price = formatInr(String(current ?? '').trim()) ?? null;
  const hasOffer = Boolean(variant.offerPrice) && Boolean(variant.regularPrice)
    && Number(variant.regularPrice) > Number(variant.offerPrice);
  return { price, regular: hasOffer ? formatInr(String(variant.regularPrice)) : null };
}

export interface HowItWorks { title: string; steps: Array<{ title: string; detail: string | null }> }
export interface InfoBlock { title: string; points: string[] }

export interface ServiceDetailsContent {
  title: string;
  overview: string | null;
  /** Variant description, only when it adds something the overview doesn't say. */
  variantDescription: string | null;
  rating: { value: number; count: number } | null;
  processingTime: string | null;
  included: string[];
  howItWorks: HowItWorks | null;
  important: InfoBlock[];
  faqs: FAQItem[];
  isEnquiryOnly: boolean;
}

const contains = (haystack: string | null, needle: string | null) =>
  Boolean(haystack && needle) && normalizeText(haystack).includes(normalizeText(needle));

export function resolveServiceDetails(data: NormalizedServiceData, variant: NormalizedVariant | null): ServiceDetailsContent {
  const service = data.service as typeof data.service & {
    description?: string | null; rating?: number | string | null; review_count?: number | null;
    rating_count?: number | null; tat_text?: string | null; estimated_days?: number | string | null; show_enquiry?: number | string | null;
  };
  const serviceText = String(service.description ?? '').trim() || null;
  const variantText = String(variant?.short_description ?? '').trim() || null;
  // One overview: the service's own description, else the variant's.
  const overview = serviceText ?? variantText;
  // Shown only when it says something the overview doesn't already say.
  const variantDescription =
    variantText && normalizeText(variantText) !== normalizeText(overview) && !contains(overview, variantText)
      ? variantText
      : null;

  const ratingValue = Number(service.rating ?? 0);
  const ratingCount = Number(service.review_count ?? service.rating_count ?? 0);
  const rating = ratingCount > 0 && ratingValue > 0 ? { value: Math.min(ratingValue, 5), count: ratingCount } : null;

  const days = Number(service.estimated_days ?? 0);
  const processingTime = String(service.tat_text ?? '').trim()
    || (Number.isFinite(days) && days > 0 ? `About ${days} working day${days === 1 ? '' : 's'}` : null);

  const journey = variant?.journey?.[0];
  const steps = Array.isArray(journey?.content)
    ? (journey!.content as unknown[]).map(step => {
        if (Array.isArray(step)) {
          const [title, detail] = step as unknown[];
          return { title: String(title ?? '').trim(), detail: String(detail ?? '').trim() || null };
        }
        return { title: String(step ?? '').trim(), detail: null };
      }).filter(step => step.title)
    : [];
  const howItWorks = steps.length ? { title: String(journey?.title ?? '').trim() || 'How it works', steps } : null;

  const important: InfoBlock[] = [];
  const seenBlocks = new Set<string>();
  const pushBlock = (title: unknown, points: unknown[]) => {
    // Drop points that just repeat the overview.
    const clean = uniqueText(points.map(p => String(p ?? ''))).filter(p => normalizeText(p) !== normalizeText(overview));
    const key = normalizeText(`${title} ${clean.join(' ')}`);
    if (!clean.length || seenBlocks.has(key)) return;
    seenBlocks.add(key);
    important.push({ title: String(title ?? '').trim(), points: clean });
  };
  for (const item of variant?.when_required ?? []) {
    pushBlock(item?.title, Array.isArray(item?.content) ? item.content : [item?.content]);
  }
  for (const item of variant?.paragraphs ?? []) {
    pushBlock(item?.title, Array.isArray(item?.content) ? item.content : [item?.content]);
  }

  const seenQuestions = new Set<string>();
  const faqs = data.faqData.filter(faq => {
    const key = normalizeText(faq.question);
    if (!key || !faq.answer.trim() || seenQuestions.has(key)) return false;
    seenQuestions.add(key);
    return true;
  });

  return {
    title: String(service.name ?? '').trim(),
    overview,
    variantDescription,
    rating,
    processingTime,
    included: uniqueText(variant?.mergedFeatures ?? []),
    howItWorks,
    important,
    faqs,
    // The legacy flag can remain set on a purchasable variant.
    isEnquiryOnly: variant?.pricing?.enquiry_only ?? (Number(service.show_enquiry) === 1),
  };
}

export interface DetailsDocument {
  key: string;
  name: string;
  requirement: 'mandatory' | 'optional' | 'conditional';
  note: string | null;
}

/**
 * Documents for the selected variant: the booking form's effective preview when
 * available (variant-scoped, conditional rules), otherwise the service list.
 */
export function resolveDocuments(
  preview: BookingDocumentPreview[] | null | undefined,
  serviceDocuments: NormalizedServiceData['documents'],
): DetailsDocument[] {
  const seen = new Set<string>();
  const out: DetailsDocument[] = [];
  const add = (doc: DetailsDocument) => {
    const key = normalizeText(doc.name);
    if (!key || seen.has(key)) return;
    seen.add(key);
    out.push(doc);
  };
  if (preview && preview.length) {
    preview.forEach(doc => add({
      key: doc.document_key,
      name: doc.document_name,
      requirement: doc.requirement,
      note: doc.condition_note || doc.instructions || null,
    }));
    return out;
  }
  serviceDocuments.forEach(doc => add({
    key: `doc-${doc.id}-${normalizeText(doc.name)}`,
    name: doc.name,
    requirement: doc.mandatory ? 'mandatory' : 'optional',
    note: null,
  }));
  return out;
}

export function selectServiceVariant<T extends { id: number }>(
  variants: T[], selected?: number | null, requested?: number,
) {
  return variants.find(v => v.id === selected) ?? variants.find(v => v.id === requested) ?? variants[0] ?? null;
}
