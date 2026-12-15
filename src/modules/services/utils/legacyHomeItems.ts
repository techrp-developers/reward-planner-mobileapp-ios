import type { ServiceItem } from '../navigation/type';
import type { HomeServiceItem, ServicePricing } from '../types/ServiceHomeTypes';
import { parseCustomerPricing } from './customerPricing';

/**
 * A Home service card's data. Published layouts always carry pricing; legacy
 * (no-layout) rows only do when the backend attached customer_pricing, and a
 * card without it simply shows no price (never `price`/`mrp`, never ₹0).
 */
export type HomeCardItem = Omit<HomeServiceItem, 'pricing'> & { pricing: ServicePricing | null };

const plain = (value: string | undefined) => {
  const text = String(value ?? '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  return text || null;
};

/** Legacy Home row → the card model the Figma Home components draw. */
export function legacyServiceToCardItem(item: ServiceItem): HomeCardItem {
  const variantId = Number(item.variant_id) > 0 ? Number(item.variant_id) : null;
  // Legacy rows carry the dashboard's Show Enquiry toggle as `enquiry`.
  const pricing = parseCustomerPricing(item.customer_pricing, { legacyShowEnquiry: Boolean(item.enquiry) });
  const enquiry = pricing ? pricing.enquiry_only : Boolean(item.enquiry);
  return {
    item_type: variantId ? 'variant' : 'service',
    key: `legacy-${item.service_id}-${variantId ?? 0}`,
    service_id: item.service_id,
    variant_id: variantId,
    title: item.name || item.title || 'Service',
    subtitle: plain(item.description),
    image_url: item.variant_image || item.service_image || item.image || null,
    background_color: null,
    background: null,
    cta_label: enquiry ? 'Enquire Now' : null,
    rating: null,
    pricing,
    // A service destination plus the displayed variant opens Details on the same price.
    navigation: { type: 'service', service_id: item.service_id },
  };
}

export function serviceCardAction({ pricing, cta_label }: Pick<HomeCardItem, 'pricing' | 'cta_label'>) {
  if (pricing?.enquiry_only || (!pricing && cta_label === 'Enquire Now')) return 'Enquire Now';
  if (!pricing?.purchasable) return 'View Details';
  return cta_label && cta_label !== 'Enquire Now' ? cta_label : 'Book Now';
}
