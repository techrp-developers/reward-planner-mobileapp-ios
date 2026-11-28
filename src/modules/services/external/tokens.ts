// Light palette is grouped separately so a dark palette can be added later.
export const lightPalette = {
  brand: '#DDA600', ink: '#111111', text: '#111827', muted: '#6B7280', canvas: '#FFFFFF',
  surface: '#F7F7FA', cream: '#FFF8EA', border: '#E7E5DF', success: '#16A34A', error: '#B42318',
  disabled: '#9CA3AF', errorSurface: '#FDECEA', transparent: 'transparent',
  shoes: { background: '#FFF1D0', icon: '#7A5A00' }, leather: { background: '#F6E7DA', icon: '#6B4423' },
  bag: { background: '#F3EBDD', icon: '#5C4A2E' }, jacket: { background: '#E6F0FA', icon: '#28527A' },
  sofa: { background: '#E8F1E6', icon: '#3F6B3A' }, helmet: { background: '#E9ECF1', icon: '#3B4558' },
  trolley: { background: '#EEE8F8', icon: '#5B3F8C' }, toy: { background: '#FBE8EC', icon: '#9A3550' },
  accessory: { background: '#FBF0D5', icon: '#7A5A00' }, neutral: { background: '#FFF8EA', icon: '#6B7280' },
};
export const statusColors = {
  NEW: { background: '#FFF4D6', text: '#7A5A00' }, CONTACTED: { background: '#E6F0FA', text: '#28527A' },
  FOLLOW_UP: { background: '#EEE8F8', text: '#5B3F8C' }, CLOSED: { background: '#EEF0F3', text: '#4B5563' },
  CANCELLED: { background: '#FDECEA', text: '#B42318' },
};
export const statusColorFor = (status: string) => statusColors[status.trim().toUpperCase() as keyof typeof statusColors] || statusColors.NEW;
export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24, section: 32 };
export const radii = { input: 14, card: 18, hero: 24, pill: 999 };
export const typography = { display: { fontSize: 28, lineHeight: 34, fontWeight: '700' as const, letterSpacing: -0.5 }, title: { fontSize: 20, lineHeight: 26, fontWeight: '700' as const, letterSpacing: -0.3 }, heading: { fontSize: 17, lineHeight: 24, fontWeight: '600' as const }, body: { fontSize: 15, lineHeight: 22 }, caption: { fontSize: 12, lineHeight: 16 } };
export const elevation = { card: { shadowColor: lightPalette.ink, shadowOpacity: 0.06, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 2 }, footer: { shadowColor: lightPalette.ink, shadowOpacity: 0.08, shadowRadius: 12, shadowOffset: { width: 0, height: -4 }, elevation: 8 } };
export const CARE = { accent: lightPalette.brand, accentSoft: lightPalette.cream, text: lightPalette.text, muted: lightPalette.muted, surface: lightPalette.canvas, surfaceSoft: lightPalette.surface, border: lightPalette.border, error: lightPalette.error, success: lightPalette.success };
export const conditionLabels: Record<string, string> = { DUST: 'Dust and dirt', STAINS: 'Stains', FADED_COLOUR: 'Faded colour', SCRATCHES: 'Scratches', CRACKS_DAMAGE: 'Cracks or damage', BAD_SMELL: 'Bad smell', WATER_DAMAGE: 'Water damage', GENERAL_MAINTENANCE: 'General maintenance' };
export function prettyLabel(code: string, label: string) {
  const original = code.toLowerCase().split('_').map(part => part.charAt(0).toUpperCase() + part.slice(1)).join(' ');
  return label === original ? conditionLabels[code] || label : label;
}

// Additional semantic surfaces used by the current light illustrations and states.
export const visualColors = {
  c333333: '#333333',
  c333333AA: '#333333AA',
  c596C51: '#596C51',
  c5D4915: '#5D4915',
  c755A16: '#755A16',
  c766020: '#766020',
  c77652F: '#77652F',
  c7B5B12: '#7B5B12',
  c7B6A3C: '#7B6A3C',
  c8A6A1C: '#8A6A1C',
  c8D8981: '#8D8981',
  cAAA69C: '#AAA69C',
  cB9B5AA: '#B9B5AA',
  cD5D2C9: '#D5D2C9',
  cD8D4CA: '#D8D4CA',
  cE8D59D: '#E8D59D',
  cE8E6DF: '#E8E6DF',
  cF0D98F: '#F0D98F',
  cF1F0EC: '#F1F0EC',
  cF5F4F0: '#F5F4F0',
  cF8E8B9: '#F8E8B9',
  cFFCC43: '#FFCC43',
  cFFFFFF: '#FFFFFF',
};

export const footerContentPadding = (height: number) => Math.max(0, height) + spacing.lg;
