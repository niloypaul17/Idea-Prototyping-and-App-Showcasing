// Screenshots every page at a PC-sized window (default 1280x800) so the wide layout can be reviewed, and reports
// pages that scroll sideways. Signs in as the demo user. Run: OUT_DIR=<folder> node scripts/wide-check.mjs [width]
import { existsSync, mkdirSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { loadEnv } from './lib/env.mjs'
const base = 'https://haatmilao.vercel.app'
const width = Number(process.argv[2] ?? 1280)
const out = process.env.OUT_DIR ?? '.'
mkdirSync(out, { recursive: true })
const env = loadEnv()
const chrome = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe']
const browser = await chromium.launch({ executablePath: chrome.find((p) => existsSync(p)) ?? chrome[0] })
const ctx = await browser.newContext({ viewport: { width, height: 800 }, deviceScaleFactor: 1, geolocation: { latitude: 23.8219, longitude: 90.4262 }, permissions: ['geolocation'] })
if (process.env.THEME) await ctx.addInitScript((t) => localStorage.setItem('hm-theme', t), process.env.THEME) // THEME=dark|light
const page = await ctx.newPage()
const bad = []
page.on('pageerror', (e) => bad.push(e.message))
const shoot = async (name, url) => {
  if (url) await page.goto(base + url, { waitUntil: 'domcontentloaded' })
  await page.waitForTimeout(2500)
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  await page.screenshot({ path: `${out}/${name}.png` })
  console.log(name.padEnd(18), wide > 1 ? `SIDEWAYS +${wide}px` : 'ok')
}
// public pages first
for (const [n, u] of [['welcome', '/welcome'], ['about', '/about'], ['terms', '/terms'], ['privacy', '/privacy'], ['cookies', '/cookies'], ['contact', '/contact'], ['login', '/login']]) await shoot(n, u)
await page.goto(`${base}/login`)
await page.getByRole('button', { name: 'I understand' }).click({ timeout: 4000 }).catch(() => {})
await page.locator('button:has-text("with email"), input[type=email]').first().click() // laptop: a button opens the form
await page.fill('input[type=email]', 'mitu.demo@haatmilao.test')
await page.fill('input[type=password]', env.DEMO_PASSWORD)
await page.click('button[type=submit]')
await page.waitForURL(`${base}/`)
await page.evaluate(() => { const k = Object.keys(localStorage).find((x) => /^sb-.*-auth-token$/.test(x)); const id = k && JSON.parse(localStorage.getItem(k) ?? '{}')?.user?.id; if (id) localStorage.setItem(`hm-permissions-asked:${id}`, '1') })
const pages = ['/', '/nearby', '/new', '/route', '/wallet', '/me', '/settings', '/active', '/scan', '/opportunities', '/opportunities/new', '/to-let', '/history', '/spare', '/tours', '/tours/new', '/games', '/games/new', '/games/daily', '/notifications', '/stay']
for (const u of pages) await shoot(u === '/' ? 'home' : u.slice(1).replace(/\//g, '_'), u)
// one of each detail page: open the first item of a list
const first = async (list, sel, name) => {
  await page.goto(base + list, { waitUntil: 'domcontentloaded' })
  await page.waitForTimeout(2500)
  const a = page.locator(sel).first()
  if (await a.count()) { await a.click(); await shoot(name) } else console.log(name.padEnd(18), '(no item to open)')
}
await first('/tours', 'a[href^="/tours/"]:not([href*="new"]):not([href*="join"])', 'tour-chat')
await first('/opportunities', 'a[href^="/opportunities/"]:not([href$="new"])', 'opportunity')
await first('/games', 'a[href^="/games/g/"]', 'arcade-game')
await first('/nearby', 'a[href^="/post/"]', 'post')
console.log(bad.length ? 'page errors: ' + bad.slice(0, 3).join(' || ') : 'no page errors')
await browser.close()
