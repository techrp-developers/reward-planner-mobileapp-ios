import { useCallback, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';

import { getAllServicesCatalog } from '../api/ServiceAPI';
import { isShowEnquiryOn } from '../utils/customerPricing';

/** Shared with Search and "See All", so every screen reads one cached catalogue. */
export const SERVICE_CATALOG_QUERY_KEY = ['services', 'catalog', 'all'];

/**
 * Ids of legacy-priced services whose dashboard "Show Enquiry" toggle is on. Only the
 * catalogue (`/service/all-services`) sends that toggle for every service; category
 * lists and related/offer rows do not.
 */
export function legacyShowEnquiryIds(rows: unknown): Set<number> {
  const ids = new Set<number>();
  if (!Array.isArray(rows)) return ids;
  for (const row of rows) {
    const id = Number(row?.id);
    const mode = row?.customer_pricing?.pricing_mode ?? row?.pricing_mode ?? 'legacy';
    if (id > 0 && mode === 'legacy' && isShowEnquiryOn(row?.show_enquiry)) ids.add(id);
  }
  return ids;
}

/**
 * `(serviceId, row?) => boolean`: is this service a legacy enquiry? A row's own toggle
 * (`show_enquiry`, or legacy Home's `enquiry`) wins; otherwise the cached catalogue answers.
 * Until the catalogue loads, rows without the toggle keep their server pricing.
 */
export function useLegacyShowEnquiry() {
  const { data } = useQuery({
    queryKey: SERVICE_CATALOG_QUERY_KEY,
    queryFn: getAllServicesCatalog,
    staleTime: 5 * 60 * 1000,
    retry: 1,
  });
  const ids = useMemo(() => legacyShowEnquiryIds(data), [data]);
  return useCallback(
    (serviceId: unknown, row?: { show_enquiry?: unknown; enquiry?: unknown } | null) => {
      if (row && row.show_enquiry !== undefined && row.show_enquiry !== null) return isShowEnquiryOn(row.show_enquiry);
      if (row?.enquiry === true) return true;
      return ids.has(Number(serviceId));
    },
    [ids],
  );
}
