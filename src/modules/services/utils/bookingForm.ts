import type { HomeStackParamList } from '../navigation/type';
// Client mirror of the backend booking form engine
// (server/app/service/v1/utils/serviceBookingForm.js: ruleMatches, coerce,
// validateAnswers, validateApplicant). It gives instant inline errors; the
// server re-runs the same rules on save and at Place Order and stays the authority.
import type {
  BookingAnswer,
  BookingAnswers,
  BookingField,
  BookingFormat,
  BookingRule,
} from '../types/ServiceBookingTypes';

export const BOOKING_FORMATS: Record<BookingFormat, { re: RegExp; message: string }> = {
  pincode: { re: /^[1-9][0-9]{5}$/, message: 'Enter a valid 6-digit PIN code.' },
  pan: { re: /^[A-Z]{5}[0-9]{4}[A-Z]$/, message: 'Enter a valid PAN (e.g. ABCDE1234F).' },
  gstin: { re: /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/, message: 'Enter a valid GSTIN.' },
  vehicle_number: { re: /^[A-Z]{2}[0-9]{1,2}[A-Z]{0,3}[0-9]{4}$/, message: 'Enter a valid vehicle registration number.' },
};

export const SUPPORTED_INPUT_TYPES = new Set([
  'text', 'number', 'email', 'mobile', 'date', 'dropdown', 'radio', 'checkbox', 'textarea',
]);

/** Same "filled" definition as the backend: '', null, false and [] are empty. */
export const isFilled = (value: unknown) =>
  !(value === undefined || value === null || value === '' || value === false || (Array.isArray(value) && !value.length));

export function ruleMatches(rule: BookingRule | null | undefined, values: BookingAnswers): boolean {
  if (!rule) return true;
  const value = values[rule.field];
  const filled = isFilled(value);
  const list = Array.isArray(value) ? value.map(String) : [String(value ?? '')];
  const ruleValues = Array.isArray(rule.value) ? rule.value.map(String) : [];
  switch (rule.op) {
    case 'filled': return filled;
    case 'empty': return !filled;
    case 'equals': return list.includes(String(rule.value));
    case 'not_equals': return !list.includes(String(rule.value));
    case 'in': return list.some(item => ruleValues.includes(item));
    case 'not_in': return !list.some(item => ruleValues.includes(item));
    default: return false;
  }
}

/** Today's date in IST as YYYY-MM-DD (the server's "today"), with no device-timezone shift. */
export const todayIst = (now = new Date()) => new Date(now.getTime() + 330 * 60000).toISOString().slice(0, 10);

/** Calendar check on a YYYY-MM-DD string, done in UTC so no timezone can shift the day. */
export const isValidIsoDate = (s: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const t = Date.parse(`${s}T00:00:00Z`);
  return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === s;
};

type Coerced = { value: BookingAnswer } | { error: string };

/** Normalise and check one raw answer the way the server does. */
export function coerce(field: Pick<BookingField, 'input_type' | 'options' | 'validation'>, raw: unknown, now = new Date()): Coerced {
  if (raw === undefined || raw === null || raw === '') return { value: null };
  const s = typeof raw === 'string' ? raw.trim() : raw;
  const v = field.validation || {};
  switch (field.input_type) {
    case 'number': {
      if (typeof s === 'boolean' || s === '' || !Number.isFinite(Number(s))) return { error: 'Enter a number.' };
      const n = Number(s);
      if (v.min !== undefined && n < v.min) return { error: `Must be at least ${v.min}.` };
      if (v.max !== undefined && n > v.max) return { error: `Must be at most ${v.max}.` };
      return { value: n };
    }
    case 'email':
      return /^[^\s@]{1,64}@[^\s@]{1,190}\.[A-Za-z]{2,}$/.test(String(s))
        ? { value: String(s).toLowerCase() }
        : { error: 'Enter a valid email address.' };
    case 'mobile': {
      const digits = String(s).replace(/[\s-]/g, '').replace(/^(\+91|91|0)(?=\d{10}$)/, '');
      return /^[6-9]\d{9}$/.test(digits) ? { value: digits } : { error: 'Enter a valid 10-digit mobile number.' };
    }
    case 'date': {
      const text = String(s);
      if (!isValidIsoDate(text)) return { error: 'Enter a valid date (YYYY-MM-DD).' };
      const min = v.min_date === 'today' ? todayIst(now) : v.min_date;
      const max = v.max_date === 'today' ? todayIst(now) : v.max_date;
      if (min && text < min) return { error: v.min_date === 'today' ? 'The date cannot be in the past.' : `The date must be on or after ${min}.` };
      if (max && text > max) return { error: v.max_date === 'today' ? 'The date cannot be in the future.' : `The date must be on or before ${max}.` };
      return { value: text };
    }
    case 'dropdown':
    case 'radio':
      return (field.options || []).some(option => option.value === String(s))
        ? { value: String(s) }
        : { error: 'Choose one of the listed options.' };
    case 'checkbox':
      if (field.options && field.options.length) {
        const chosen = (Array.isArray(s) ? s : [s]).map(String);
        if (chosen.some(item => !field.options!.some(option => option.value === item))) return { error: 'Choose from the listed options.' };
        return { value: [...new Set(chosen)] };
      }
      if (s === true || s === 'true' || s === 1 || s === '1' || s === 'on') return { value: true };
      if (s === false || s === 'false' || s === 0 || s === '0') return { value: false };
      return { error: 'Tick or untick this box.' };
    case 'text':
    case 'textarea': {
      const text = String(s);
      if (/[<>]/.test(text)) return { error: 'Remove < and > characters.' };
      const max = v.max_length ?? (field.input_type === 'textarea' ? 2000 : 255);
      if (text.length > max) return { error: `Use at most ${max} characters.` };
      if (v.min_length && text.length < v.min_length) return { error: `Use at least ${v.min_length} characters.` };
      if (v.format) {
        const upper = text.toUpperCase().replace(/\s+/g, '');
        const format = BOOKING_FORMATS[v.format];
        if (!format) return { error: 'This field uses a format the app does not support yet.' };
        return format.re.test(upper) ? { value: upper } : { error: format.message };
      }
      return { value: text };
    }
    default:
      // Never let an unknown type through as free text.
      return { error: 'This field type is not supported by this version of the app.' };
  }
}

const coercedValue = (result: Coerced): BookingAnswer | undefined => ('value' in result ? result.value : undefined);

/** Values every condition is evaluated against (clean values only, as on the server). */
export function conditionValues(fields: BookingField[], answers: BookingAnswers, now = new Date()): BookingAnswers {
  const values: BookingAnswers = {};
  for (const field of fields) {
    const value = coercedValue(coerce(field, answers[field.key], now));
    if (value !== undefined) values[field.key] = value;
  }
  return values;
}

export const isFieldVisible = (field: BookingField, values: BookingAnswers) => ruleMatches(field.visible_when, values);

export const isFieldRequired = (field: BookingField, values: BookingAnswers) =>
  field.is_required || (field.required_when ? ruleMatches(field.required_when, values) : false);

export interface AnswerValidation {
  valid: boolean;
  errors: Record<string, string>;
  /** Visible, valid, non-empty answers: exactly what should be submitted. */
  answers: BookingAnswers;
  visibleKeys: string[];
}

/** Mirror of the server's validateAnswers: hidden fields are dropped, conditions use clean values. */
export function validateAnswers(fields: BookingField[], input: BookingAnswers, now = new Date()): AnswerValidation {
  const errors: Record<string, string> = {};
  const answers: BookingAnswers = {};
  const visibleKeys: string[] = [];
  const values = conditionValues(fields, input, now);
  for (const field of fields) {
    if (!isFieldVisible(field, values)) continue;
    visibleKeys.push(field.key);
    const result = coerce(field, input[field.key], now);
    const value = coercedValue(result);
    const empty = value === null || value === undefined || value === false || (Array.isArray(value) && !value.length);
    if ('error' in result) errors[field.key] = result.error;
    else if (isFieldRequired(field, values) && empty) errors[field.key] = `${field.label} is required.`;
    else if (!empty || value === false) answers[field.key] = value as BookingAnswer;
  }
  return { valid: !Object.keys(errors).length, errors, answers, visibleKeys };
}

/** Raw answers restricted to fields that are currently visible (stale hidden values removed). */
export function pruneHiddenAnswers(fields: BookingField[], input: BookingAnswers, now = new Date()): BookingAnswers {
  const values = conditionValues(fields, input, now);
  const out: BookingAnswers = {};
  for (const field of fields) {
    if (isFieldVisible(field, values) && input[field.key] !== undefined) out[field.key] = input[field.key];
  }
  return out;
}

export interface SomeoneElseInput {
  name: string;
  mobile: string;
  email: string;
  relationship: string;
}

/** Mirror of validateApplicant for "someone else" (Myself uses the account's own values server-side). */
export function validateSomeoneElse(input: SomeoneElseInput, relationships: string[]): Record<string, string> {
  const errors: Record<string, string> = {};
  const name = input.name.trim().slice(0, 120);
  if (!name || name.length < 2) errors['applicant.name'] = "Enter the applicant's full name.";
  else if (/[<>0-9]/.test(name)) errors['applicant.name'] = 'Use letters only in the name.';
  const mobile = coerce({ input_type: 'mobile', options: null, validation: {} }, input.mobile);
  if ('error' in mobile || !coercedValue(mobile)) errors['applicant.mobile'] = 'error' in mobile ? mobile.error : "Enter the applicant's mobile number.";
  if (input.email.trim()) {
    const email = coerce({ input_type: 'email', options: null, validation: {} }, input.email);
    if ('error' in email) errors['applicant.email'] = email.error;
  }
  if (!relationships.includes(input.relationship)) errors['applicant.relationship'] = "Choose the applicant's relationship to you.";
  return errors;
}

/** "parent" → "Parent", "relative" → "Relative" (labels for backend relationship values). */
export const relationshipLabel = (value: string) =>
  value ? value.replace(/_/g, ' ').replace(/^\w/, c => c.toUpperCase()) : value;

const validId = (id: number) => Number.isSafeInteger(id) && id > 0;

export function validBookingRoute(params?: HomeStackParamList['BookingDetails']) {
  switch (params?.mode) {
    case 'cart': return true;
    case 'buy_now': return validId(params.serviceId) && validId(params.variantId);
    case 'bundle': return validId(params.bundleId) && Array.isArray(params.selectedItems)
      && params.selectedItems.length > 0 && params.selectedItems.every(validId);
    default: return false;
  }
}

export function bookingLoadState(userId: number | undefined, loading: boolean, failed: boolean, count: number) {
  if (!userId) return 'session';
  if (loading) return 'loading';
  if (failed) return 'error';
  return count ? 'ready' : 'empty';
}
