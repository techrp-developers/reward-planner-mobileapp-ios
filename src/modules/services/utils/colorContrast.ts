// Picks readable text colours for manager-chosen card backgrounds.
type Rgb = [number, number, number];

const parseHex = (hex: string): Rgb | null => {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})(?:[0-9a-f]{2})?$/i.exec(hex.trim());
  if (!m) return null;
  const h = m[1].length === 3 ? m[1].split('').map(c => c + c).join('') : m[1];
  return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)) as Rgb;
};

/** WCAG relative luminance, 0 (black) … 1 (white). */
const luminance = ([r, g, b]: Rgb) => {
  const ch = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b);
};

const contrast = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

const mix = (a: Rgb, b: Rgb, t: number): Rgb => [0, 1, 2].map(i => Math.round(a[i] * (1 - t) + b[i] * t)) as Rgb;

/**
 * True when light text reads better than dark text on this background. For a
 * gradient, the colour 30% along is sampled: that's where a card's copy sits.
 */
export function prefersLightText(background: string | { from: string; to: string } | null | undefined, darkText: string): boolean {
  if (!background) return false;
  const sample = typeof background === 'string'
    ? parseHex(background)
    : (() => {
        const from = parseHex(background.from);
        const to = parseHex(background.to);
        return from && to ? mix(from, to, 0.3) : null;
      })();
  const dark = parseHex(darkText);
  if (!sample || !dark) return false;
  const bg = luminance(sample);
  return contrast(bg, 1) > contrast(bg, luminance(dark));
}
