// Screenshot the BUILT app (dist/) before it is deployed, without starting a server: the browser's
// requests for https://app.local/ are answered from the dist folder (the database is the real one).
// Run: npm run build, then
//   node scripts/shot-dist.mjs <path, e.g. /tours/ID?tab=settings> <out.png> [width] [height]
//   SHOT_AS=<demo email> signs in as someone else (default Mitu). SHOT_CLICK=<css> clicks it first.
//   SHOT_SCROLL=<px> scrolls down first.
//   SHOT_RM=1 runs with "reduce motion" on. SHOT_RING=1 runs the Home ring checks.
//   SHOT_THEME=dark (or light) picks the colour mode.
import { existsSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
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
  reducedMotion: process.env.SHOT_RM ? 'reduce' : 'no-preference',
})
await serveDist(context)
// SHOT_READY=1 shows the parts that wait for the newest database migrations (screenshots only)
if (process.env.SHOT_READY) await context.route('**/rest/v1/rpc/remove_my_tag', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: 'null' }))
const page = await context.newPage()
const problems = []
page.on('console', (m) => m.type() === 'error' && problems.push(m.text()))
page.on('pageerror', (e) => problems.push(e.message))

await page.goto(`${base}/login`)
await page.getByRole('button', { name: 'I understand' }).click({ timeout: 4000 }).catch(() => {})
await page.locator('button:has-text("with email"), input[type=email]').first().click() // laptop: a button opens the form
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
if (process.env.SHOT_FILE) {
  await page.locator('input[type=file][multiple]').first().setInputFiles(process.env.SHOT_FILE.split(','))
  await page.waitForTimeout(1500)
  for (const name of (process.env.SHOT_TAPS ?? '').split(',').filter(Boolean)) await page.getByRole('button', { name }).first().click()
  await page.waitForTimeout(600)
}
// SHOT_PROBE=<file.mjs> runs its default export(page, context) before the screenshot
if (process.env.SHOT_PROBE) await (await import(pathToFileURL(process.env.SHOT_PROBE))).default(page, context)
if (process.env.SHOT_RING) {
  // ring checks: front icons tappable at rest, then one wheel notch glides instead of jumping, dock still spins
  const blocked = await page.$$eval('.orbit-icon[data-back="0"]', (els) =>
    els.filter((e) => { const r = e.getBoundingClientRect(); return !e.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)) }).map((e) => e.getAttribute('aria-label')))
  console.log('front icons not tappable:', blocked.join(', ') || 'none')
  const ringAt = () => page.$eval('[data-fold="ring"]', (e) => e.style.transform || 'rest')
  await page.mouse.move(width / 2, height / 2)
  await page.mouse.wheel(0, 200)
  await page.waitForTimeout(60)
  console.log('60 ms after a wheel notch:', await ringAt())
  await page.waitForTimeout(1200)
  console.log('1.2 s after:', await ringAt())
  await page.mouse.wheel(0, 900)
  await page.waitForTimeout(1200)
  console.log('docked:', await page.$eval('.ring-dock', (e) => getComputedStyle(e).opacity), 'spin:', await page.$eval('.ring-dock-spin', (e) => getComputedStyle(e).animationName))
  await page.click('.ring-dock')
  await page.waitForTimeout(150)
  console.log('150 ms after tapping the dock, scrollY:', await page.evaluate(() => Math.round(scrollY)))
  await page.waitForTimeout(900)
  console.log('then scrollY:', await page.evaluate(() => Math.round(scrollY)))
}
await page.screenshot({ path: out })
const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
console.log(overflow > 0 ? `scrolls sideways by ${overflow}px` : 'no sideways scroll')
console.log(problems.length ? ['browser errors:', ...problems.slice(0, 6)].join('\n  ') : 'no browser errors')
await browser.close()
