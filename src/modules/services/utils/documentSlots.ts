import type {
  DocumentApplicant,
  OrderDocument,
  ParentOrderDocuments,
} from '../types/ServiceBookingTypes';

/**
 * Applicant-scoped document slots (backend migration 20261204_01).
 *
 * Multi-applicant orders return one entry per (applicant, document) with a `slot_ref`.
 * Two entries can share a document_key (PAN for you and PAN for a parent), so the
 * slot_ref — not the key — is the identity of a requirement, and the multipart field
 * name is `upload_field` (the slot_ref). Orders placed before the migration have no
 * slots and keep document_key as both identity and field name.
 */

export const isSlotMode = (data: Pick<ParentOrderDocuments, 'document_mode' | 'documents'> | null | undefined) =>
  data?.document_mode === 'applicant_slots' ||
  Boolean(data?.documents?.some(doc => typeof doc.slot_ref === 'string' && doc.slot_ref.length > 0));

/** Stable identity of one requirement on this order. */
export const documentId = (doc: Pick<OrderDocument, 'slot_ref' | 'document_key'>) =>
  doc.slot_ref || doc.document_key;

/** Multipart field name the server maps to this requirement. */
export const uploadField = (doc: Pick<OrderDocument, 'upload_field' | 'slot_ref' | 'document_key'>) =>
  doc.upload_field || doc.slot_ref || doc.document_key;

export const isMandatoryDocument = (doc: Pick<OrderDocument, 'requirement' | 'is_mandatory'>) =>
  doc.requirement ? doc.requirement === 'mandatory' : Boolean(doc.is_mandatory);

/** Still needed: mandatory and either not uploaded or rejected. */
export const isOutstandingDocument = (doc: OrderDocument) =>
  isMandatoryDocument(doc) && (!doc.uploaded || doc.verification_status === 'rejected');

/** "You" for the account holder; otherwise the applicant's name and relationship. */
export function applicantLabel(applicant: DocumentApplicant | null | undefined): { title: string; subtitle: string | null } {
  if (!applicant || applicant.applicant_type !== 'someone_else') {
    return { title: 'You', subtitle: 'Account holder' };
  }
  const name = String(applicant.name ?? '').trim();
  const relationship = String(applicant.relationship ?? '').trim();
  const pretty = relationship ? relationship.charAt(0).toUpperCase() + relationship.slice(1).replace(/_/g, ' ') : '';
  return { title: name || pretty || 'Other applicant', subtitle: name && pretty ? pretty : null };
}

export type DocumentGroup<T extends OrderDocument = OrderDocument> = {
  /** applicant_ref, or 'all' for legacy orders. */
  key: string;
  /** Null for legacy orders: no applicant heading is shown. */
  title: string | null;
  subtitle: string | null;
  /** The account holder's own documents. */
  isSelf: boolean;
  /** Services on this order that need documents from this applicant. */
  services: string[];
  documents: T[];
  outstanding: number;
};

/**
 * Groups requirements by applicant, in the order the server returned them (the
 * account holder first when present). Legacy orders return a single untitled group.
 */
export function groupDocumentsByApplicant<T extends OrderDocument>(documents: T[], slotMode: boolean): DocumentGroup<T>[] {
  if (!slotMode) {
    return [{
      key: 'all',
      title: null,
      subtitle: null,
      isSelf: true,
      services: unique(documents.flatMap(doc => doc.for_services ?? [])),
      documents,
      outstanding: documents.filter(isOutstandingDocument).length,
    }];
  }
  const groups = new Map<string, DocumentGroup<T>>();
  for (const doc of documents) {
    const key = doc.applicant?.applicant_ref || 'self';
    let group = groups.get(key);
    if (!group) {
      const label = applicantLabel(doc.applicant);
      group = {
        key, title: label.title, subtitle: label.subtitle,
        isSelf: doc.applicant?.applicant_type !== 'someone_else',
        services: [], documents: [], outstanding: 0,
      };
      groups.set(key, group);
    }
    group.documents.push(doc);
    group.services = unique([...group.services, ...(doc.for_services ?? [])]);
    if (isOutstandingDocument(doc)) group.outstanding += 1;
  }
  const list = [...groups.values()];
  // Account holder first; others keep server order.
  return list.sort((a, b) => Number(b.isSelf) - Number(a.isSelf));
}

/**
 * Requirements still needed. Prefers the server's outstanding_slots list in slot mode
 * so the count matches what the server will accept.
 */
export function outstandingIds(data: ParentOrderDocuments): string[] {
  if (isSlotMode(data) && Array.isArray(data.outstanding_slots)) return data.outstanding_slots;
  return data.documents.filter(isOutstandingDocument).map(documentId);
}

/** Short service line for a requirement: "For PAN Card, Passport". */
export const servicesLine = (doc: Pick<OrderDocument, 'for_services' | 'service_orders'>) => {
  const names = unique([
    ...(doc.for_services ?? []),
    ...(doc.service_orders ?? []).map(link => link.service_name),
  ]);
  return names.length ? `For ${names.join(', ')}` : null;
};

function unique(values: string[]) {
  return [...new Set(values.map(v => String(v ?? '').trim()).filter(Boolean))];
}
