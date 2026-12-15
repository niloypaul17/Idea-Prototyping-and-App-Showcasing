// Contrast check for the theme tokens in src/index.css (WCAG: 4.5 text, 3 big text/UI). Run: node scripts/contrast-check.mjs
const L = (h) => { const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2] }
const cr = (a, b) => { const [x, y] = [L(a), L(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05) }
const sets = {
  light: { paper: '#f3eee9', surface: '#fbf8f5', ink900: '#171717', ink700: '#45403b', ink500: '#6b645d', accent: '#a64b06', onAccent: '#ffffff', brand: '#f4770b', tint: '#fbebdc' },
  dark: { paper: '#0e0e10', surface: '#1a1a1d', ink900: '#f3f4f6', ink700: '#c9ccd1', ink500: '#9a9ea6', accent: '#f4770b', onAccent: '#0e0e10', brand: '#f4770b', tint: '#2c1a0b' },
}
for (const [n, t] of Object.entries(sets)) {
  const rows = [['ink900 on paper', t.ink900, t.paper, 4.5], ['ink700 on paper', t.ink700, t.paper, 4.5], ['ink500 on paper', t.ink500, t.paper, 4.5], ['ink500 on surface', t.ink500, t.surface, 4.5], ['accent text on paper', t.accent, t.paper, 4.5], ['accent text on surface', t.accent, t.surface, 4.5], ['accent text on tint', t.accent, t.tint, 4.5], ['text on accent fill', t.onAccent, t.accent, 4.5], ['focus ring (accent) vs paper', t.accent, t.paper, 3]]
  for (const [l, a, b, min] of rows) { const r = cr(a, b); console.log(`${n.padEnd(5)} ${l.padEnd(24)} ${r.toFixed(2)} ${r >= min ? 'ok' : 'FAIL (needs ' + min + ')'}`) }
}
