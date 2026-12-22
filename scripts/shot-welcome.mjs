// Pictures of the phone welcome page from the BUILT app (dist/): the opening frame by frame, sign in, sign up and back.
// Also reports sideways scroll and browser errors. Run: npm run build, then
//   node scripts/shot-welcome.mjs <out folder> [width] [height] [light|dark]
import { existsSync, mkdirSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { DIST_BASE, serveDist } from './lib/dist.mjs'

const [out = 'shots', w = '375', h = '812', theme = 'light'] = process.argv.slice(2)
mkdirSync(out, { recursive: true })
const chrome = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe']
const browser = await chromium.launch({ executablePath: chrome.find((p) => existsSync(p)) ?? chrome[0] })
const context = await browser.newContext({ viewport: { width: Number(w), height: Number(h) }, isMobile: true, hasTouch: true, serviceWorkers: 'block' })
await serveDist(context)
await context.addInitScript((t) => {
  localStorage.setItem('hm-theme', t)
  sessionStorage.setItem('haatmilao.testing-notice.welcome', '1')
  sessionStorage.setItem('haatmilao.testing-notice.signin', '1')
}, theme)
const page = await context.newPage()
const problems = []
page.on('console', (m) => m.type() === 'error' && problems.push(m.text()))
page.on('pageerror', (e) => problems.push(e.message))
let n = 0
const shot = async (name) => {
  const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
  if (over > 0) problems.push(`${name}: scrolls sideways by ${over}px`)
  await page.screenshot({ path: `${out}/${String(n++).padStart(2, '0')}-${name}.png` })
}
// frames: pictures every so often while something moves
const frames = async (name, count, gap) => {
  for (let i = 0; i < count; i++) {
    await shot(name)
    await page.waitForTimeout(gap)
  }
}
await page.goto(`${DIST_BASE}/welcome`)
await page.waitForSelector('.pw-opening-stage')
await frames('opening', 13, 160)
await page.waitForTimeout(1500)
await shot('welcome')
await page.getByRole('link', { name: 'Sign in' }).click()
await frames('to-signin', 4, 130)
await page.waitForTimeout(1500)
await shot('signin')
await page.getByRole('button', { name: 'Sign up' }).click()
await frames('to-signup', 3, 130)
await page.waitForTimeout(1500)
await shot('signup')
await page.getByRole('link', { name: 'Back' }).click()
await page.waitForTimeout(2000)
await shot('back')
await page.evaluate(() => scrollTo(0, 99999))
await page.waitForTimeout(700)
await shot('welcome-bottom')
console.log(`${theme} ${w}x${h}:`, problems.length ? problems.join('\n') : 'no problems')
await browser.close()
