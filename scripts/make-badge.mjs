// The small one-colour picture for a phone's status bar (push notifications): only its shape is used.
// Run: node scripts/make-badge.mjs   -> public/icons/badge-96.png
import { readFileSync } from 'node:fs'
import { launch } from './lib/look.mjs'

const hands = readFileSync('src/components/Logo.tsx', 'utf8').match(/export const HAND_GREEN[\s\S]*?\n\]/)[0].match(/'[^']+'/g).map((d) => `<path d=${d.replaceAll("'", '"')}/>`).join('')
const browser = await launch()
const page = await browser.newPage({ viewport: { width: 96, height: 96 } })
await page.setContent(`<body style="margin:0;background:transparent"><svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="-1 -1 26 26" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${hands}</svg></body>`)
await page.screenshot({ path: 'public/icons/badge-96.png', omitBackground: true })
await browser.close()
