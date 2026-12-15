import axios from "axios";
import { getAuthHeaders, clearAuthToken } from "../../common/auth/api/AuthAPI";
import { BASE_API_URL } from "./api";
import type { OrderDocument, ParentOrderDocuments } from "../types/ServiceBookingTypes";


type RequiredDocumentItem = {
  service_document_id?: number;
  document_id?: number;
  id?: number;
  document_name?: string;
  is_mandatory?: number | boolean;
  uploaded?: boolean;
  file_path?: string | null;
};

const getErrorMessage = (error: any, fallback: string) => {
  return String(
    error?.response?.data?.message ||
    error?.response?.data?.error ||
    error?.response?.data?.details ||
    error?.message ||
    fallback,
  );
};


// ==============================
// 📄 1. Get Required Documents
// ==============================
export const getRequiredDocuments = async (order_id: number) => {
  try {
    const headers = await getAuthHeaders();
    const candidates = [
      `${BASE_API_URL}/service-order-documents/documents/${order_id}`,
      `${BASE_API_URL}/service-order-documents/documents/${order_id}/`,
    ];

    for (const url of candidates) {
      try {
        const res = await axios.get(url, { headers });
        const list = Array.isArray(res?.data?.data)
          ? res.data.data
          : Array.isArray(res?.data)
            ? res.data
            : [];

        return {
          ...res.data,
          data: list as RequiredDocumentItem[],
        };
      } catch (innerError: any) {
        if (Number(innerError?.response?.status) === 404) {
          continue;
        }
        throw innerError;
      }
    }

    return { success: true, data: [] as RequiredDocumentItem[] };

  } catch (error: any) {
    if (error?.response?.status === 401) {
      await clearAuthToken();
    }

    console.error("❌ Get Documents Error:", error?.response?.status ?? error?.status ?? 'network', error?.response?.data?.code ?? error?.code ?? '');
    throw new Error(getErrorMessage(error, 'Unable to fetch required documents'));
  }
};


// ─── Types ────────────────────────────────────────────────────────────────────

/** One requirement of a parent order (frozen at order time for orders after 20261203_01). */
export type ServiceDocument = OrderDocument;

export type ParentDocumentsResponse = {
  success: boolean;
  data: ParentOrderDocuments & { can_submit: boolean };
};

/** Server limits (server/middleware/mediaUpload/serviceDocumentUpload.js). */
export const DOCUMENT_MAX_BYTES = 10 * 1024 * 1024;
export const DOCUMENT_ALLOWED_HINT = 'Photo, video, PDF or Office file · max 10 MB';

export type SubmitDocumentPayload = {
  /**
   * Multipart field name: the slot's upload_field (slot_ref) on multi-applicant orders,
   * the document_key on legacy orders. Use uploadField() from utils/documentSlots.
   */
  field: string;
  document_number?: string | null;
  expiry_date?: string | null;       // ISO date string e.g. "2027-06-13"
  file: {
    uri: string;
    name: string;
    type: string;                    // e.g. "image/jpeg", "application/pdf"
  };
};

export type SubmitDocumentsResponse = {
  success: boolean;
  message?: string;
  data?: any;
};

/**
 * True when a submission may have been saved even though it failed here: no response at all
 * (network drop, timeout) or a gateway error (502/503/504). Any other status is the API's own
 * answer. Check the order's documents before asking the customer to upload again.
 */
export const isSubmissionOutcomeUnknown = (err: any): boolean => {
  const status = err?.response?.status;
  return !err?.response || status === 502 || status === 503 || status === 504;
};

// ─── GET ──────────────────────────────────────────────────────────────────────

/**
 * Fetch all documents required for a parent service order
 * GET /v1/service-order-documents/parent-documents/:parentOrderId
 */
export const fetchParentOrderDocuments = async (
  parentOrderId: string
): Promise<ParentDocumentsResponse> => {
  const headers = await getAuthHeaders();
  const res = await axios.get(
    `${BASE_API_URL}/service-order-documents/parent-documents/${parentOrderId}`,
    { headers }
  );
  return res.data;
};

// ─── POST ─────────────────────────────────────────────────────────────────────

/**
 * Submit documents for a parent service order (multipart/form-data)
 * POST /v1/service-orders/submit-documents/:parentOrderId
 */
export const submitParentOrderDocuments = async (
  parentOrderId: string,
  documents: SubmitDocumentPayload[],
  options: { partial?: boolean; onProgress?: (fraction: number) => void } = {},
): Promise<SubmitDocumentsResponse> => {
  const authHeaders = await getAuthHeaders();
  const formData = new FormData();

  documents.forEach((doc) => {
    // One file per requirement, keyed by its upload field (slot_ref or legacy document_key).
    formData.append(doc.field, {
      uri: doc.file.uri,
      name: doc.file.name,
      type: doc.file.type,
    } as any);

    // The server reads document_number_<field> / expiry_date_<field> (YYYY-MM-DD).
    if (doc.document_number) {
      formData.append(`document_number_${doc.field}`, doc.document_number);
    }

    if (doc.expiry_date) {
      formData.append(`expiry_date_${doc.field}`, doc.expiry_date);
    }
  });

  // Upload later: save what was picked now; the order stays documents_pending.
  if (options.partial) {
    formData.append('partial', 'true');
  }

  const res = await axios.post(
    `${BASE_API_URL}/service-orders/submit-documents/${parentOrderId}`,
    formData,
    {
      headers: {
        ...authHeaders,
        "Content-Type": "multipart/form-data",
      },
      onUploadProgress: options.onProgress
        ? (event: { loaded: number; total?: number }) => {
            if (event.total) options.onProgress?.(Math.min(event.loaded / event.total, 1));
          }
        : undefined,
    }
  );

  return res.data;
};