// In-memory booking references for the current session.
//
// Only opaque booking_ref strings are kept: no applicant details or answers,
// nothing written to AsyncStorage. Entries are scoped to the signed-in user so
// one account can never pick up another's drafts. Cart lines don't strictly
// need this (the server finds cart drafts by cart_item_id and
// GET /service-booking/summary?source=cart returns their refs); buy-now and
// bundle lines do, so a customer can go back from Review & Pay and edit the
// same draft instead of creating a new one.

export type BookingLineKey =
  | { source: 'buy_now'; serviceId: number; variantId: number }
  | { source: 'cart'; cartItemId: number }
  | { source: 'bundle'; bundleId: number; bundleItemId: number };

const refs = new Map<string, string>();

const lineId = (userId: number, line: BookingLineKey) => {
  switch (line.source) {
    case 'buy_now': return `${userId}:bn:${line.serviceId}:${line.variantId}`;
    case 'cart': return `${userId}:ct:${line.cartItemId}`;
    case 'bundle': return `${userId}:bd:${line.bundleId}:${line.bundleItemId}`;
  }
};

export const getBookingRef = (userId: number | null | undefined, line: BookingLineKey) =>
  userId ? refs.get(lineId(userId, line)) ?? null : null;

export const setBookingRef = (userId: number | null | undefined, line: BookingLineKey, bookingRef: string) => {
  if (userId && bookingRef) refs.set(lineId(userId, line), bookingRef);
};

export const forgetBookingRef = (userId: number | null | undefined, line: BookingLineKey) => {
  if (userId) refs.delete(lineId(userId, line));
};

/** Forget references the server no longer knows (expired or consumed by an order). */
export const forgetBookingRefValue = (bookingRef: string) => {
  for (const [key, value] of refs) if (value === bookingRef) refs.delete(key);
};

/** Called on logout / session expiry, and after an order consumes the drafts. */
export const clearBookingSession = (userId?: number | null) => {
  if (!userId) {
    refs.clear();
    return;
  }
  const prefix = `${userId}:`;
  for (const key of [...refs.keys()]) if (key.startsWith(prefix)) refs.delete(key);
};
