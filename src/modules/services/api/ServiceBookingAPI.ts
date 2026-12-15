// /v1/service-booking — booking details before payment (customer token via the shared client).
// Contract: backend docs/service-booking-flow-integration.md §2.
import api from '../../common/auth/api/axios';
import type {
  BookingDraft,
  BookingFormResponse,
  BookingSummary,
  BookingValidateResponse,
  SaveBookingDetailsBody,
} from '../types/ServiceBookingTypes';

const BASE = '/v1/service-booking';

/** Error thrown by every booking/checkout call: HTTP status, backend `code`, message and `data`. */
export class ServiceApiError extends Error {
  status: number;
  code: string | null;
  data: unknown;

  constructor(status: number, code: string | null, message: string, data?: unknown) {
    super(message);
    this.name = 'ServiceApiError';
    this.status = status;
    this.code = code;
    this.data = data;
  }
}

type AxiosLikeError = { response?: { status?: number; data?: { code?: string; message?: string; data?: unknown } }; message?: string };

/** Normalises an Axios failure without logging request bodies or personal data. */
export const toServiceApiError = (error: unknown, fallback: string): ServiceApiError => {
  if (error instanceof ServiceApiError) return error;
  const e = error as AxiosLikeError;
  const body = e?.response?.data;
  return new ServiceApiError(
    Number(e?.response?.status ?? 0),
    body?.code ?? null,
    body?.message || e?.message || fallback,
    body?.data,
  );
};

async function call<T>(run: () => Promise<{ data: { success?: boolean; data?: T; message?: string; code?: string } }>, fallback: string): Promise<T> {
  try {
    const res = await run();
    if (res.data?.success === false || res.data?.data == null) {
      throw new ServiceApiError(0, res.data?.code ?? null, res.data?.message || fallback);
    }
    return res.data.data as T;
  } catch (error) {
    throw toServiceApiError(error, fallback);
  }
}

/** Effective form for one variant, with this customer's prefill values. */
export const getBookingForm = async (serviceId: number, variantId: number) => {
  const form = await call<BookingFormResponse>(
    () => api.get(`${BASE}/form`, { params: { service_id: serviceId, variant_id: variantId } }),
    'Unable to load the booking form.',
  );
  if (Number(form.service_id) !== serviceId || Number(form.variant_id) !== variantId ||
      !Array.isArray(form.fields) || !form.settings || !form.applicant?.self ||
      !Array.isArray(form.applicant.options) || !Array.isArray(form.applicant.relationships)) {
    throw new ServiceApiError(0, null, 'Unable to load the booking form.');
  }
  return form;
};

/** Creates a draft. Incomplete details are saved too, with status "invalid" and `errors`. */
export const createBookingDetails = (body: SaveBookingDetailsBody) =>
  call<BookingDraft>(() => api.post(`${BASE}/details`, body), 'Unable to save booking details.');

/** Updates an existing draft; always use this once a booking_ref exists. */
export const updateBookingDetails = (bookingRef: string, body: SaveBookingDetailsBody) =>
  call<BookingDraft>(
    () => api.put(`${BASE}/details/${encodeURIComponent(bookingRef)}`, body),
    'Unable to save booking details.',
  );

export const getBookingDetails = (bookingRef: string) =>
  call<BookingDraft>(() => api.get(`${BASE}/details/${encodeURIComponent(bookingRef)}`), 'Unable to load booking details.');

export const deleteBookingDetails = (bookingRef: string) =>
  call<unknown>(() => api.delete(`${BASE}/details/${encodeURIComponent(bookingRef)}`), 'Unable to remove booking details.');

/** Rechecks a draft against the current published form, variant and availability. */
export const validateBookingDetails = (bookingRef: string) =>
  call<BookingValidateResponse>(
    () => api.post(`${BASE}/details/${encodeURIComponent(bookingRef)}/validate`),
    'Unable to check booking details.',
  );

/** Status of every cart line (`source=cart`) or of the given buy-now / bundle references. */
export const getBookingSummary = (query: { source: 'cart' } | { bookingRefs: string[] }) =>
  call<BookingSummary>(
    () => api.get(`${BASE}/summary`, {
      params: 'source' in query ? { source: 'cart' } : { booking_refs: query.bookingRefs.join(',') },
    }),
    'Unable to load booking details.',
  );
