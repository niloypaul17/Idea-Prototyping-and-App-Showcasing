// Live check of the Stay map: opens it for Cox's Bazar, zooms in with the mouse wheel (the camera should tilt into
// 3D and the notice should show), then taps a pin (flies to the hotel, details sheet with booking links).
// Run: SHOT_THEME=light node scripts/stay-check.mjs [baseUrl]   (signs in as the demo user like scripts/shot.mjs)
import { existsSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { loadEnv } from './lib/env.mjs'
const base = process.argv[2] ?? 'https://haatmilao.vercel.app'
const env = loadEnv()
const chrome = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe']
const browser = await chromium.launch({ executablePath: chrome.find((p) => existsSync(p)) ?? chrome[0] })
const context = await browser.newContext({ viewport: { width: Number(process.env.SHOT_W ?? 414), height: 800 }, deviceScaleFactor: 1 })
const page = await context.newPage()
const problems = []
page.on('console', (m) => m.type() === 'error' && problems.push(m.text()))
await page.goto(`${base}/login`)
await page.getByRole('button', { name: 'I understand' }).click({ timeout: 4000 }).catch(() => {})
await page.locator('button:has-text("with email"), input[type=email]').first().click() // laptop: a button opens the form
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
await page.getByRole('button', { name: /Near the tour/ }).click()
await page.getByText(/· (3D view|flat view)/).waitFor({ timeout: 30000 })
await page.waitForTimeout(3000)
const out = process.env.OUT_DIR ?? '.'
const c = await page.locator('.stay-map').boundingBox()
await page.mouse.move(c.x + c.width / 2, c.y + c.height / 2)
for (let i = 0; i < 9; i++) { await page.mouse.wheel(0, -240); await page.waitForTimeout(150) }
await page.waitForTimeout(3500)
console.log('3D notice:', await page.locator('[role=status]').first().innerText().catch(() => '(none)'))
console.log('pin position style:', await page.locator('.stay-pin').first().evaluate((e) => getComputedStyle(e).position), '(must be absolute: MapLibre places it)')
// a pin must stay on its spot while the map is dragged: its offset from the map's centre changes by exactly the drag distance
const pin = page.locator('.stay-pin').first()
const b0 = await pin.boundingBox()
await page.mouse.move(c.x + c.width / 2, c.y + c.height / 2)
await page.mouse.down(); await page.mouse.move(c.x + c.width / 2 + 60, c.y + c.height / 2, { steps: 8 }); await page.mouse.up()
await page.waitForTimeout(800)
const b1 = await pin.boundingBox()
console.log('pin moved with the map by', Math.round(b1.x - b0.x), 'px for a 60 px drag')
await page.screenshot({ path: `${out}/stay-3d.png` })
await page.locator('.stay-pin').first().dispatchEvent('click')
await page.waitForTimeout(4500)
await page.screenshot({ path: `${out}/stay-hotel.png` })
console.log('details sheet:', await page.getByRole('dialog').first().innerText().then((t) => t.slice(0, 120).replace(/\n/g, ' | ')).catch(() => '(none)'))
// the kind tabs: choosing one fades the other kind's pins
await page.getByRole('button', { name: 'Close details' }).click()
await page.getByRole('button', { name: 'Save money' }).click()
await page.waitForTimeout(800)
console.log('faded pins:', await page.locator('.stay-pin[data-dim="1"]').count(), 'of', await page.locator('.stay-pin').count(), '| blue:', await page.locator('.stay-pin[data-tier="saver"]').count(), 'orange:', await page.locator('.stay-pin[data-tier="comfort"]').count())
await page.screenshot({ path: `${out}/stay-tab.png` })
console.log(problems.length ? ['browser errors:', ...problems].join('\n  ') : 'no browser errors')
await browser.close()
