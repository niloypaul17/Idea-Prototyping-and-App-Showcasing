// Pictures of the phone page (PhoneAuth.tsx) from the BUILT app (dist/): the opening frame by frame, sign in, sign up, forgot.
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
await shot('signin')
await page.waitForTimeout(2500)
await shot('corner-logo') // the logo in the corner is mid handshake
await page.getByRole('button', { name: 'Sign up', exact: true }).click()
await frames('to-signup', 4, 130)
await page.waitForTimeout(1500)
await shot('signup')
await page.getByLabel('Full name').fill('Test Person')
await page.getByLabel('Email', { exact: true }).fill('test@example.com')
await page.getByLabel('Password', { exact: true }).fill('Abcdef12!')
await shot('signup-password')
await page.getByLabel('Confirm password').fill('Abcdef12!')
await page.locator('.terms-check').click({ position: { x: 10, y: 10 } })
await page.getByRole('button', { name: 'Continue', exact: true }).click()
await page.waitForTimeout(1200)
await shot('signup-part2') // never submitted: no account, no email
await page.getByRole('button', { name: 'Sign in', exact: true }).click()
await frames('to-signin', 3, 130)
await page.waitForTimeout(1300)
await page.getByRole('button', { name: 'Forgot password?' }).click()
await page.waitForTimeout(1000)
await shot('forgot')
console.log(`${theme} ${w}x${h}:`, problems.length ? problems.join('\n') : 'no problems')
await browser.close()
