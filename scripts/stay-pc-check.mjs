// Live check of the Stay screen on a PC-sized window: the card row moves with the mouse wheel and the arrow buttons,
// and the mouse-wheel zoom tilts the map step by step (no jump). Run: node scripts/stay-pc-check.mjs [baseUrl]
import { existsSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { loadEnv } from './lib/env.mjs'
const base = process.argv[2] ?? 'https://haatmilao.vercel.app'
const env = loadEnv()
const chrome = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe']
const browser = await chromium.launch({ executablePath: chrome.find((p) => existsSync(p)) ?? chrome[0] })
const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 })
const page = await context.newPage()
const problems = []
page.on('console', (m) => m.type() === 'error' && problems.push(m.text()))
await page.goto(`${base}/login`)
await page.getByRole('button', { name: 'I understand' }).click({ timeout: 4000 }).catch(() => {})
await page.getByRole('button', { name: /with email/ }).click()
await page.fill('input[type=email]', 'mitu.demo@haatmilao.test')
await page.fill('input[type=password]', env.DEMO_PASSWORD)
await page.click('button[type=submit]')
await page.waitForURL(`${base}/`)
await page.evaluate((t) => {
  localStorage.setItem('hm-theme', t)
  const k = Object.keys(localStorage).find((x) => /^sb-.*-auth-token$/.test(x))
  const id = k && JSON.parse(localStorage.getItem(k) ?? '{}')?.user?.id
  if (id) localStorage.setItem(`hm-permissions-asked:${id}`, '1')
}, process.env.SHOT_THEME ?? 'light')
await page.goto(`${base}/stay?lat=21.4272&lng=91.9758&name=Cox%27s%20Bazar&from=2026-12-20&to=2026-12-23&n=3`)
await page.goto(`${base}/stay?lat=21.4272&lng=91.9758&name=Cox%27s%20Bazar&from=2026-12-20&to=2026-12-23&n=3`)
await page.getByRole('button', { name: /Near the tour/ }).click()
await page.getByText(/· (3D view|flat view)/).waitFor({ timeout: 60000 })
await page.waitForTimeout(2500)
const out = process.env.OUT_DIR ?? '.'
const row = page.locator('ul.snap-x')
const sl = () => row.evaluate((e) => Math.round(e.scrollLeft))
const box = await row.boundingBox()
await page.mouse.move(box.x + box.width / 2, box.y + 40)
await page.mouse.wheel(0, 300)
await page.waitForTimeout(400)
console.log('card row after wheel down 300:', await sl(), '(must be > 0)')
await page.getByRole('button', { name: 'Next hotels' }).click()
await page.waitForTimeout(900)
console.log('after Next arrow:', await sl())
await page.getByRole('button', { name: 'Previous hotels' }).click()
await page.waitForTimeout(900)
console.log('after Previous arrow:', await sl())
const c = await page.locator('.stay-map').boundingBox()
await page.mouse.move(c.x + c.width / 2, c.y + c.height / 3)
const pitches = []
for (let i = 0; i < 12; i++) {
  await page.mouse.wheel(0, -120)
  await page.waitForTimeout(250)
  pitches.push(await page.evaluate(() => document.querySelector('.maplibregl-ctrl-compass .maplibregl-ctrl-icon')?.style?.transform || ''))
}
console.log('compass tilt while zooming in:', pitches.join(' | '))
await page.screenshot({ path: `${out}/pc-zoomed.png` })
console.log(problems.length ? 'browser errors: ' + problems.slice(0, 3).join(' || ') : 'no browser errors')
await browser.close()
