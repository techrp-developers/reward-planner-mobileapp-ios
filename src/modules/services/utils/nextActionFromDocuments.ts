import type { ParentOrderDocuments, PaymentNextAction } from '../types/ServiceBookingTypes';

export function nextActionFromDocuments(
  docs: Pick<ParentOrderDocuments, 'outstanding_mandatory' | 'outstanding_slots' | 'documents'>,
): PaymentNextAction {
  if ((docs.outstanding_mandatory ?? []).length || (docs.outstanding_slots ?? []).length) return 'upload_documents';
  if (docs.documents.some(doc => (doc.requirement ?? (doc.is_mandatory ? 'mandatory' : 'optional')) === 'mandatory')) {
    // Mandatory documents exist, but none are outstanding.
    return 'track_service';
  }
  return docs.documents.length ? 'upload_optional_documents_or_track' : 'track_service';
}
