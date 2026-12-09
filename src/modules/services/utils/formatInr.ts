// Formats backend rupee amounts ("1062.00", "250.60") for display without
// converting them through floating point, so paise are never rounded away.
//   "900.00" → "₹900"   "2124" → "₹2,124"   "250.60" → "₹250.60"   "14160.5" → "₹14,160.50"
const RUPEE = '₹';

/** Indian digit grouping: 1234567 → 12,34,567. */
const groupIndian = (digits: string) => {
  if (digits.length <= 3) return digits;
  const lastThree = digits.slice(-3);
  const rest = digits.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return `${rest},${lastThree}`;
};

/** Returns null for anything that isn't a non-negative decimal amount. */
export function formatInr(value: string | null | undefined): string | null {
  if (typeof value !== 'string') return null;
  const match = /^(\d+)(?:\.(\d+))?$/.exec(value.trim());
  if (!match) return null;
  const whole = match[1].replace(/^0+(?=\d)/, '');
  const fraction = (match[2] ?? '').padEnd(2, '0');
  // Keep two decimals when any paise are present; the backend is authoritative
  // on rounding, so extra digits beyond two are shown rather than rounded.
  const paise = /^0+$/.test(fraction) ? '' : fraction.replace(/(\d{2,}?)0+$/, '$1');
  return `${RUPEE}${groupIndian(whole)}${paise ? `.${paise}` : ''}`;
}
