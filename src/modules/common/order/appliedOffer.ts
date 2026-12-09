export type AppliedOffer = Record<string, any> & {
  id?: number | string;
  title?: string;
  name?: string;
  code?: string;
  discount_amount?: number | string;
  discount?: number | string;
};

export function getAppliedOffer(value: unknown): AppliedOffer | null {
  if (!value || typeof value !== 'object') return null;
  const data = value as Record<string, any>;
  if (data.offer && typeof data.offer === 'object') return data.offer as AppliedOffer;
  if (data.applied_offer && typeof data.applied_offer === 'object') return data.applied_offer as AppliedOffer;
  if (data.discount_amount != null || data.discount != null || data.code != null) return data as AppliedOffer;
  return null;
}
