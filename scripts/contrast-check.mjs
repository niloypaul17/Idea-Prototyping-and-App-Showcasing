// Contrast check for the theme tokens in src/index.css (WCAG: 4.5 for text, 3 for lines, icons and focus rings).
// Run: node scripts/contrast-check.mjs   (exit code 1 if any pair fails)
const L = (h) => { const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2] }
const cr = (a, b) => { const [x, y] = [L(a), L(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05) }
const sets = {
  light: { paper: '#faf8f3', surface: '#ffffff', ink950: '#08090b', ink900: '#14161a', ink700: '#43464b', ink500: '#666a70', ink300: '#c9cac4', accent: '#a8cf63', strong: '#2f4a12', onAccent: '#08090b', tint: '#eaf3d2', focus: '#08090b', urgent: '#b3261e', pin: '#4f7a1a' },
  dark: { paper: '#0b1325', surface: '#131d35', ink950: '#f7f9f8', ink900: '#e8efec', ink700: '#bcc9c3', ink500: '#8e9f98', ink300: '#3a4663', accent: '#f2b53a', strong: '#a9cdbe', onAccent: '#0b1325', tint: '#16283a', focus: '#a9cdbe', urgent: '#ff453a', pin: '#4f7a1a' },
}
let bad = 0
for (const [n, t] of Object.entries(sets)) {
  const rows = [
    ['ink950 on paper', t.ink950, t.paper, 4.5], ['ink900 on paper', t.ink900, t.paper, 4.5], ['ink700 on paper', t.ink700, t.paper, 4.5],
    ['ink500 on paper', t.ink500, t.paper, 4.5], ['ink500 on surface', t.ink500, t.surface, 4.5],
    ['accent-strong on paper', t.strong, t.paper, 4.5], ['accent-strong on surface', t.strong, t.surface, 4.5], ['accent-strong on tint', t.strong, t.tint, 4.5],
    ['text on accent fill', t.onAccent, t.accent, 4.5], ['urgent on paper', t.urgent, t.paper, 4.5],
    ['focus ring vs paper', t.focus, t.paper, 3], ['focus ring vs surface', t.focus, t.surface, 3],
    ['accent-strong icon vs paper', t.strong, t.paper, 3],
    ['map pin vs white tile', t.pin, '#ffffff', 3],
  ]
  for (const [l, a, b, min] of rows) { const r = cr(a, b); if (r < min) bad++; console.log(`${n.padEnd(5)} ${l.padEnd(28)} ${r.toFixed(2)} ${r >= min ? 'ok' : 'FAIL (needs ' + min + ')'}`) }
}
// lime is a fill, never text: show why
console.log(`note  sage on ivory ${cr('#a8cf63', '#faf8f3').toFixed(2)} (so lime is never used as text or a lone indicator)`)
process.exit(bad ? 1 : 0)
