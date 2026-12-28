// Lists every size in the app that is not on the scale of planning/DESIGN_GUIDE.md. Exit code 1 if there is one.
//   node scripts/design-check.mjs
import { globSync, readFileSync } from 'node:fs'

const SPACE = [0, 1, 2, 4, 8, 16, 24, 32, 48], TEXT = [13, 15, 17, 20, 24, 30], CORNER = [0, 1, 2, 4, 8, 12, 16, 24]
// drawings, not layout: a game board, the glass lens, a figure shown as the picture of a screen
const DRAWN = /\/(games|liquid-glass)\//
const BIG = { 'components/GameFace.tsx': 'the poster of a game', 'components/HomeHead.tsx': 'the greeting on a computer', 'components/WayStats.tsx': 'kilometres as a picture', 'pages/Wallet.tsx': 'the balance as a picture', 'pages/WelcomeAuth.tsx': 'the first words of the app', 'components/welcome-auth.css': 'the welcome page', 'components/feed/looks.css': 'posts as posters', 'components/feed/stories.css': 'words on a story', 'components/code.css': 'the six digits', 'tour/chat.css': 'a message of one emoji' }
const found = [], note = (f, what) => found.push(`${f.padEnd(44)} ${what}`)
for (const f of globSync('src/**/*.{tsx,css}').map((x) => x.replaceAll('\\', '/')).filter((x) => !DRAWN.test(x))) {
  const s = readFileSync(f, 'utf8'), big = Object.keys(BIG).some((b) => f.endsWith(b))
  if (f.endsWith('.tsx')) {
    for (const [text] of s.matchAll(/"[^"\n]*"|'[^'\n]*'|`[^`]*`/g)) {
      for (const [m, , v] of text.matchAll(/(?<![\w-])-?((?:p|m)[xytrbl]?|gap(?:-[xy])?|space-[xy])-([\d.]+|\[\d+px\])(?![\w.\-/])/g)) if (!SPACE.includes(v[0] === '[' ? parseInt(v.slice(1)) : v * 4)) note(f, m)
      for (const [m, v] of text.matchAll(/(?<![\w-])text-\[(\d+)px\]/g)) if (!TEXT.includes(+v) && !big) note(f, m)
      for (const [m, v] of text.matchAll(/(?<![\w-])rounded(?:-[trbl]{1,2})?-(sm|md|\[\d+px\])/g)) if (v[0] !== '[' || !CORNER.includes(parseInt(v.slice(1)))) note(f, m)
    }
  } else {
    for (const [, prop, , value] of s.matchAll(/(?<![\w-])((padding|margin|gap|row-gap|column-gap)(?:-[a-z-]+)?):([^;}]+)/g)) if (!/calc|env/.test(value)) for (const [, v] of value.matchAll(/(?<![\w.])(\d+(?:\.\d+)?)px/g)) if (!SPACE.includes(+v) && !big) note(f, `${prop}:${value}`)
    for (const [m, v] of s.matchAll(/font-size:\s*([\d.]+)px/g)) if (!TEXT.includes(+v) && !big) note(f, m)
    for (const [, value] of s.matchAll(/border-radius:([^;}]+)/g)) for (const [, v] of value.matchAll(/(?<![\w.])(\d+(?:\.\d+)?)px/g)) if (!CORNER.includes(+v) && v < 99) note(f, `border-radius:${value}`)
  }
}
console.log(found.join('\n') || 'every size is on the scale')
console.log(`\nLeft out on purpose: ${Object.entries(BIG).map(([f, why]) => `${f.split('/').pop()} (${why})`).join(', ')}; games and the glass lens`)
process.exitCode = found.length ? 1 : 0
