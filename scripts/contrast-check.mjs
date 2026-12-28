// Can it be read outside in the sun? Checks the colours of src/index.css, light and dark: main text 7:1, small and quiet
// text 4.5:1, borders of fields, icons and the focus ring 3:1. Run: node scripts/contrast-check.mjs   (exit code 1 if one fails)
import { readFileSync } from 'node:fs'

const css = readFileSync('src/index.css', 'utf8')
const tokens = (from) => Object.fromEntries([...css.slice(from, css.indexOf('\n}', from)).matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})/g)].map((m) => [m[1].replace('color-', ''), m[2]]))
const light = tokens(css.indexOf('@theme')), dark = { ...light, ...tokens(css.indexOf('Dark palette:')) }
const L = (h) => { const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2] }
const ratio = (a, b) => { const [x, y] = [L(a), L(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05) }
const on = ['paper', 'surface']
const PAIRS = [
  ...on.flatMap((b) => [['ink-950', b, 7], ['ink-900', b, 7], ['ink-700', b, 7], ['ink-500', b, 4.5], ['accent-strong', b, 4.5], ['urgent', b, 4.5], ['line', b, 3], ['focus', b, 3]]),
  ['on-accent', 'accent', 4.5], ['accent-strong', 'accent-tint', 4.5], ['urgent', 'urgent-tint', 4.5], ['caution', 'caution-tint', 4.5], ['ink-700', 'ink-100', 4.5],
]
let bad = 0
for (const [name, t] of Object.entries({ light, dark })) for (const [a, b, min] of PAIRS) {
  const r = t[a] && t[b] ? ratio(t[a], t[b]) : 0
  if (r < min) bad++
  console.log(`${r >= min ? 'ok  ' : 'FAIL'} ${name.padEnd(5)} ${`${a} on ${b}`.padEnd(30)} ${r.toFixed(2)}${r < min ? ` (needs ${min})` : ''}`)
}
process.exitCode = bad ? 1 : 0
