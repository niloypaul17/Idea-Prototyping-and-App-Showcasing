// Contrast check for the theme tokens in src/index.css (WCAG: 4.5 for text, 3 for lines, icons and focus rings).
// Run: node scripts/contrast-check.mjs   (exit code 1 if any pair fails)
const L = (h) => { const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2] }
const cr = (a, b) => { const [x, y] = [L(a), L(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05) }
const sets = {
  light: { paper: '#faf5ec', surface: '#fffdf8', ink950: '#0f1b1a', ink900: '#1a2625', ink700: '#46514e', ink500: '#5f6965', ink300: '#cfc8b8', accent: '#0f5e58', strong: '#0b4f4a', onAccent: '#ffffff', tint: '#dcefe9', focus: '#0b4f4a', urgent: '#b3261e', pin: '#0f5e58', coral: '#e8583b' },
  dark: { paper: '#0b1325', surface: '#131d35', ink950: '#f7f9f8', ink900: '#e8efec', ink700: '#bcc9c3', ink500: '#8e9f98', ink300: '#3a4663', accent: '#f2b53a', strong: '#a9cdbe', onAccent: '#0b1325', tint: '#16283a', focus: '#a9cdbe', urgent: '#ff453a', pin: '#0f5e58', coral: '#f2b53a' },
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
    ['coral marker vs paper', t.coral, t.paper, 3], ['text on coral', n === 'light' ? t.ink950 : t.onAccent, t.coral, 4.5],
    ['map pin vs white tile', t.pin, '#ffffff', 3],
  ]
  for (const [l, a, b, min] of rows) { const r = cr(a, b); if (r < min) bad++; console.log(`${n.padEnd(5)} ${l.padEnd(28)} ${r.toFixed(2)} ${r >= min ? 'ok' : 'FAIL (needs ' + min + ')'}`) }
}
process.exit(bad ? 1 : 0)
