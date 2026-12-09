export const statusColors = {
  NEW: { background: '#EFF6FF', text: '#1D4ED8' },
  CONTACTED: { background: '#FFF7ED', text: '#C2410C' },
  CANCELLED: { background: '#FEF2F2', text: '#B91C1C' },
  CLOSED: { background: '#F3F4F6', text: '#374151' },
} as const;

export function prettyLabel(key: string, fallback: string): string {
  if (key === 'CRACKS_DAMAGE' && (!fallback || fallback === 'Cracks Damage')) {
    return 'Cracks or damage';
  }
  if (fallback && fallback !== 'Unknown') return fallback;
  return keyToDefaultLabel(key);
}

function keyToDefaultLabel(key: string): string {
  if (key === 'CRACKS_DAMAGE') return 'Cracks or damage';
  if (key === 'UNKNOWN') return 'Unknown';
  return key;
}

export function statusColorFor(status: string) {
  const key = String(status || '').toUpperCase();
  if (key === 'CONTACTED') return statusColors.CONTACTED;
  if (key === 'CANCELLED') return statusColors.CANCELLED;
  if (key === 'CLOSED') return statusColors.CLOSED;
  return statusColors.NEW;
}

export function footerContentPadding(measuredHeight: number): number {
  const measured = Number(measuredHeight);
  return Number.isFinite(measured) && measured > 0 ? measured + 16 : 16;
}
