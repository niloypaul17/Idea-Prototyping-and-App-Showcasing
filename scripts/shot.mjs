// One quick phone screenshot of one page, to check a change on the live site.
// Run: node scripts/shot.mjs <url> <out.png> [selector to scroll to] [width]
//   Signs in as the demo user Mitu first when the url is not /about, /terms or /welcome
//   (or as SHOT_AS=<demo email>, e.g. admin.one@haatmilao.test for the admin panel).
//   Also reports whether the page scrolls sideways, and any browser errors (e.g. blocked by the CSP).
//   SHOT_THEME=dark|light: shoot in that theme.
//   SHOT_SCROLLING=1: shoots while scrolling down (to see the phone bottom bar in its small size).
import { existsSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { loadEnv } from './lib/env.mjs'

const [url, out, selector, w] = process.argv.slice(2)
if (!url || !out) throw new Error('usage: node scripts/shot.mjs <url> <out.png> [selector] [width]')
const width = Number(w ?? 375)
const env = loadEnv()
const chrome = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
]
const browser = await chromium.launch({
  executablePath: chrome.find((p) => existsSync(p)) ?? chrome[0],
})
const context = await browser.newContext({
  viewport: { width, height: 812 },
  deviceScaleFactor: 2,
  isMobile: width < 768,
  hasTouch: width < 768,
  geolocation: { latitude: 23.8219, longitude: 90.4262 },
  permissions: ['geolocation'],
})
const page = await context.newPage()
// browser errors (e.g. something the Content-Security-Policy blocked) are printed at the end
const problems = []
page.on('console', (m) => m.type() === 'error' && problems.push(m.text()))
page.on('pageerror', (e) => problems.push(e.message))
const base = new URL(url).origin

if (!/\/(about|terms|welcome)/.test(url)) {
  await page.goto(`${base}/login`)
  await page
    .getByRole('button', { name: 'I understand' })
    .click({ timeout: 4000 })
    .catch(() => {})
  await page.locator('button:has-text("with email"), input[type=email]').first().click() // laptop: a button opens the form
  await page.fill('input[type=email]', process.env.SHOT_AS ?? 'mitu.demo@haatmilao.test') // SHOT_AS=<email> to sign in as someone else
  await page.fill('input[type=password]', env.DEMO_PASSWORD)
  await page.click('button[type=submit]')
  await page.waitForURL(`${base}/`)
}
if (process.env.SHOT_THEME) // SHOT_THEME=dark|light
  await page.evaluate((t) => localStorage.setItem('hm-theme', t), process.env.SHOT_THEME)
// mark the first-run "Allow access" sheet as seen so it never hides the screen
await page.evaluate(() => {
  const k = Object.keys(localStorage).find((x) => /^sb-.*-auth-token$/.test(x))
  const id = k && JSON.parse(localStorage.getItem(k) ?? '{}')?.user?.id
  if (id) localStorage.setItem(`hm-permissions-asked:${id}`, '1')
}).catch(() => {}) // signed-out pages: no storage on about:blank yet
await page.goto(url)
// close the "in testing" notice if it shows (sign-in page)
if (/\/(login|welcome)/.test(url))
  await page
    .getByRole('button', { name: 'I understand' })
    .click({ timeout: 5000 })
    .catch(() => {})
await page.waitForTimeout(2500)
if (selector) await page.locator(selector).first().scrollIntoViewIfNeeded()
await page.waitForTimeout(800)
if (process.env.SHOT_CLICK) {
  // SHOT_CLICK="Open menu": click the button with that label first (e.g. to shoot the side bar)
  await page.getByRole('button', { name: process.env.SHOT_CLICK }).first().click()
  await page.waitForTimeout(Number(process.env.SHOT_WAIT ?? 900)) // SHOT_WAIT=<ms> to wait longer (e.g. a map loading)
}
if (process.env.SHOT_SCROLLING) {
  // keep scrolling down in small steps and shoot before the bar's "stopped scrolling" timer runs out
  for (let i = 0; i < 12; i++) {
    await page.evaluate(() => window.scrollBy(0, 40))
    await page.waitForTimeout(60)
  }
  await page.waitForTimeout(120)
}
await page.screenshot({ path: out })
const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
console.log(overflow > 0 ? `scrolls sideways by ${overflow}px` : 'no sideways scroll')
console.log(problems.length ? ['browser errors:', ...problems].join('\n  ') : 'no browser errors')
await browser.close()
