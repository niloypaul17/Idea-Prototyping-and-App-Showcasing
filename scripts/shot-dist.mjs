// Screenshot the BUILT app (dist/) before it is deployed, without starting a server: the browser's
// requests for https://app.local/ are answered from the dist folder (the database is the real one).
// Run: npm run build, then
//   node scripts/shot-dist.mjs <path, e.g. /tours/ID?tab=settings> <out.png> [width] [height]
//   SHOT_AS=<demo email> signs in as someone else (default Mitu). SHOT_CLICK=<css> clicks it first.
//   SHOT_SCROLL=<px> scrolls down first.
//   SHOT_THEME=dark (or light) picks the colour mode.
import { existsSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { loadEnv } from './lib/env.mjs'
import { DIST_BASE, serveDist } from './lib/dist.mjs'

const [path, out, w, h] = process.argv.slice(2)
if (!path || !out) throw new Error('usage: node scripts/shot-dist.mjs <path> <out.png> [width] [height]')
const width = Number(w ?? 390)
const height = Number(h ?? 844)
const env = loadEnv()
const base = DIST_BASE
const chrome = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
]
const browser = await chromium.launch({ executablePath: chrome.find((p) => existsSync(p)) ?? chrome[0] })
const context = await browser.newContext({
  viewport: { width, height },
  deviceScaleFactor: 2,
  isMobile: width < 768,
  hasTouch: width < 768,
  serviceWorkers: 'block',
})
await serveDist(context)
const page = await context.newPage()
const problems = []
page.on('console', (m) => m.type() === 'error' && problems.push(m.text()))
page.on('pageerror', (e) => problems.push(e.message))

await page.goto(`${base}/login`)
await page.getByRole('button', { name: 'I understand' }).click({ timeout: 4000 }).catch(() => {})
await page.getByRole('button', { name: /with email/ }).click()
await page.fill('input[type=email]', process.env.SHOT_AS ?? 'mitu.demo@haatmilao.test')
await page.fill('input[type=password]', env.DEMO_PASSWORD)
await page.click('button[type=submit]')
await page.waitForURL(`${base}/`)
// skip the one-time permissions sheet
await page.evaluate(() => {
  for (const k of Object.keys(localStorage)) if (k.startsWith('sb-')) {
    const id = JSON.parse(localStorage.getItem(k) ?? '{}')?.user?.id
    if (id) localStorage.setItem(`hm-permissions-asked:${id}`, '1')
  }
})
if (process.env.SHOT_THEME) await page.evaluate((t) => localStorage.setItem('hm-theme', t), process.env.SHOT_THEME)
await page.goto(base + path)
await page.waitForTimeout(3500)
if (process.env.SHOT_CLICK) {
  await page.locator(process.env.SHOT_CLICK).first().click()
  await page.waitForTimeout(900)
}
if (process.env.SHOT_SCROLL) {
  await page.evaluate((y) => window.scrollTo(0, y), Number(process.env.SHOT_SCROLL))
  await page.waitForTimeout(900)
}
await page.screenshot({ path: out })
const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
console.log(overflow > 0 ? `scrolls sideways by ${overflow}px` : 'no sideways scroll')
console.log(problems.length ? ['browser errors:', ...problems.slice(0, 6)].join('\n  ') : 'no browser errors')
await browser.close()
