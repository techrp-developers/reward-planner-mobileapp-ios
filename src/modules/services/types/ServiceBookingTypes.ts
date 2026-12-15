// Booking Details / Review & Pay / Upload Documents contract.
// Source: backend docs/service-booking-flow-integration.md (2026-12-03) and
// server/app/service/v1/utils/serviceBookingForm.js. Field names are the API's.

export type BookingSource = 'buy_now' | 'cart' | 'bundle';
export type ApplicantType = 'self' | 'someone_else';
export type BookingStatus = 'missing' | 'complete' | 'invalid';
export type AddressRequirement = 'billing' | 'service_location';

export type BookingInputType =
  | 'text' | 'number' | 'email' | 'mobile' | 'date'
  | 'dropdown' | 'radio' | 'checkbox' | 'textarea';

export type BookingRuleOp = 'equals' | 'not_equals' | 'in' | 'not_in' | 'filled' | 'empty';

export interface BookingRule {
  field: string;
  op: BookingRuleOp;
  /** string for equals/not_equals, string[] for in/not_in, absent for filled/empty. */
  value?: string | string[];
}

export type BookingFormat = 'pincode' | 'pan' | 'gstin' | 'vehicle_number';

export interface BookingValidation {
  min?: number;
  max?: number;
  min_length?: number;
  max_length?: number;
  format?: BookingFormat;
  /** YYYY-MM-DD or "today" (IST). */
  min_date?: string;
  max_date?: string;
}

export interface BookingOption {
  value: string;
  label: string;
}

export interface BookingField {
  key: string;
  label: string;
  input_type: BookingInputType;
  options: BookingOption[] | null;
  is_required: boolean;
  visible_when: BookingRule | null;
  required_when: BookingRule | null;
  validation: BookingValidation;
  placeholder: string | null;
  help_text: string | null;
  prefill: 'name' | 'mobile' | 'email' | null;
  sort_order: number;
}

/** A single answer: text/number/date/choice → string|number, multi-checkbox → string[], tick box → boolean. */
export type BookingAnswer = string | number | boolean | string[] | null;
export type BookingAnswers = Record<string, BookingAnswer>;

export interface BookingApplicantProfile {
  name: string | null;
  mobile: string | null;
  email: string | null;
}

export interface BookingDocumentPreview {
  document_key: string;
  document_name: string;
  requirement: 'mandatory' | 'optional' | 'conditional';
  condition_note?: string | null;
  instructions?: string | null;
}

export interface BookingFormResponse {
  service_id: number;
  variant_id: number;
  service_name: string;
  variant_title: string | null;
  /** null when the service has no published booking form (applicant only). */
  form_version: number | null;
  settings: { address_requirement: AddressRequirement; allow_someone_else: boolean };
  applicant: {
    options: ApplicantType[];
    relationships: string[];
    self: BookingApplicantProfile;
  };
  fields: BookingField[];
  prefill: BookingAnswers;
  documents_preview: BookingDocumentPreview[];
}

export interface BookingApplicant {
  applicant_type: ApplicantType;
  name: string | null;
  mobile: string | null;
  email: string | null;
  relationship: string | null;
}

/** Saved draft (full values; only ever returned to the owning customer). */
export interface BookingDraft {
  booking_ref: string;
  source: BookingSource;
  service_id: number;
  variant_id: number;
  cart_item_id: number | null;
  bundle_id: number | null;
  bundle_item_id: number | null;
  status: BookingStatus;
  errors: Record<string, string>;
  applicant: BookingApplicant;
  answers: BookingAnswers;
  expires_at: string;
  form_version: number | null;
}

export interface SaveBookingDetailsBody {
  source: BookingSource;
  service_id: number;
  variant_id: number;
  cart_item_id?: number;
  bundle_id?: number;
  bundle_item_id?: number;
  applicant_type: ApplicantType;
  applicant?: { name: string; mobile: string; email?: string; relationship: string };
  answers: BookingAnswers;
}

export interface BookingValidateResponse {
  booking_ref: string;
  valid: boolean;
  status: BookingStatus;
  errors: Record<string, string>;
  code: string | null;
  form_version: number | null;
}

/** One line in summary / preview `booking.items`. Applicant data is masked here. */
export interface BookingItemStatus {
  key: string;
  service_id: number;
  variant_id: number;
  cart_item_id: number | null;
  bundle_item_id: number | null;
  service_name: string;
  form_version: number | null;
  has_form_fields: boolean;
  status: BookingStatus;
  booking_ref: string | null;
  applicant: BookingApplicant | null;
  errors: Record<string, string>;
  code: string | null;
}

export interface BookingSummary {
  enforced: boolean;
  ready: boolean;
  required_address_type: AddressRequirement;
  items: BookingItemStatus[];
}

/** `data.booking` on every checkout preview. */
export interface CheckoutBookingBlock extends BookingSummary {
  available: boolean;
}

export interface TaxBreakdown {
  taxable_amount: string;
  gst_amount: string;
  govt_fee_amount: string;
  follow_up_fee_amount: string;
}

export type PaymentNextAction = 'upload_documents' | 'upload_optional_documents_or_track' | 'track_service';

export interface VerifyPaymentData {
  redirect_to?: string;
  parent_order_id: string;
  booking_references: string[];
  status: string;
  next_action: PaymentNextAction;
  documents_required: number;
  documents_optional: number;
}

export type DocumentVerificationStatus = 'pending' | 'verified' | 'rejected';

export interface OrderDocument {
  document_key: string;
  document_name: string;
  is_mandatory: boolean;
  is_expirable: boolean;
  uploaded: boolean;
  expiry_date: string | null;
  document_number: string | null;
  file_url: string | null;
  requirement?: 'mandatory' | 'optional';
  instructions?: string | null;
  condition_note?: string | null;
  requires_document_number?: boolean;
  number_label?: string | null;
  for_services?: string[];
  verification_status?: DocumentVerificationStatus | null;
  rejection_reason?: string | null;
  // ── Applicant slots (backend migration 20261204_01; absent on legacy orders) ──
  /** Stable identity of this upload requirement (one per applicant + document). */
  slot_ref?: string;
  /** Multipart field name to upload this slot with (equals slot_ref). */
  upload_field?: string;
  /** True when another applicant on the order needs the same document_key. */
  shared_key?: boolean;
  /** 'order' documents belong to one order item and are never shared. */
  subject?: 'applicant' | 'order';
  applicant?: DocumentApplicant | null;
  uploaded_at?: string | null;
  service_orders?: DocumentServiceOrderLink[];
}

/** Who a slot belongs to. Visible only to the owning customer. */
export interface DocumentApplicant {
  applicant_ref: string;
  applicant_type: 'self' | 'someone_else' | string;
  name: string | null;
  relationship: string | null;
}

export interface DocumentServiceOrderLink {
  order_ref: string | null;
  service_name: string;
  variant_title?: string | null;
  status: string;
  requirement: 'mandatory' | 'optional';
}

export type DocumentMode = 'legacy' | 'applicant_slots';

export interface ParentOrderDocuments {
  parent_order_id: string;
  /** Missing on legacy responses; treat as 'legacy'. */
  document_mode?: DocumentMode;
  can_submit?: boolean;
  outstanding_mandatory?: string[];
  /** slot_refs still needed (applicant_slots mode only). */
  outstanding_slots?: string[];
  documents: OrderDocument[];
}

export interface DocumentSubmissionResponse {
  success: boolean;
  message: string;
  data?: {
    status: 'documents_pending' | 'documents_uploaded' | string;
    saved_documents?: string[];
    /** slot_refs saved by this request (applicant_slots mode). */
    saved_slots?: string[];
    missing_documents?: Array<{ document_key: string; document_name: string; slot_ref?: string; applicant?: DocumentApplicant | null }>;
    /** Sent again unchanged (a retry): already on the server, not re-uploaded. */
    already_saved_documents?: string[];
    already_saved_slots?: string[];
    parent_order_id?: string;
    /** Customer-facing order references (order_ref of each item). */
    booking_references?: string[];
  };
}

/** Backend refusal codes the booking journey reacts to. */
export type BookingErrorCode =
  | 'BOOKING_DETAILS_REQUIRED'
  | 'BOOKING_DETAILS_INVALID'
  | 'BOOKING_VARIANT_CHANGED'
  | 'SERVICE_PRICE_CHANGED'
  | 'SERVICE_ENQUIRY_ONLY'
  | 'SERVICE_SETTLEMENT_DISABLED'
  | 'DOCUMENT_SLOT_AMBIGUOUS'
  | 'DOCUMENT_SLOT_CLOSED';
