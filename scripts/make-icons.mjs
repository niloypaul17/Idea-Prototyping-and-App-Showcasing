// Makes the app icons (favicon, home-screen icons) from the logo: charcoal tile, white mark. Free: playwright + Chrome.
// Run: node scripts/make-icons.mjs   -> public/favicon.svg and public/icons/*-v4.png
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright-core'

const svg = readFileSync('public/favicon.svg', 'utf8').replace('#0f7a4d', '#171717').replace(/fill="#171717"\/><g fill="#fff"/, 'fill="#171717"/><g fill="#fff"')
writeFileSync('public/favicon.svg', svg)
const mark = svg.match(/<g fill="#fff"[\s\S]*<\/g>/)[0]
const chrome = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe']
const browser = await chromium.launch({ executablePath: chrome.find((p) => existsSync(p)) ?? chrome[0] })
// size, how much of the tile the mark fills (maskable icons keep the mark inside the safe zone), rounded corners or full bleed
const jobs = [
  ['icons/apple-touch-icon-v4.png', 180, 1, false],
  ['icons/icon-192-v4.png', 192, 1, true],
  ['icons/icon-512-v4.png', 512, 1, true],
  ['icons/maskable-512-v4.png', 512, 0.7, false],
]
for (const [file, size, scale, round] of jobs) {
  const page = await browser.newPage({ viewport: { width: size, height: size } })
  await page.setContent(`<body style="margin:0;background:transparent"><svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 256 256"><rect width="256" height="256" rx="${round ? 56 : 0}" fill="#171717"/><g transform="translate(128 128) scale(${scale}) translate(-128 -128)">${mark}</g></svg></body>`)
  await page.screenshot({ path: `public/${file}`, omitBackground: true })
  await page.close()
}
await browser.close()
console.log('icons made')
