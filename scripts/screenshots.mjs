// Opens the app in Chrome at phone, tablet and laptop sizes, signs in as a demo user,
// visits every screen, saves screenshots and checks that no page scrolls sideways.
//
// Run: node scripts/screenshots.mjs [baseUrl] [widths]
//   baseUrl  default http://localhost:5173 (npm run dev)
//   widths   default 375,414 (the main phone range), e.g. 320,360,375,390,414,768,1024,1440
//            Under 768 the page is emulated as a phone (touch, mobile browser); 768 and up as tablet/laptop.
// Output: $SHOTS_DIR (default docs/screenshots) /<width>/<screen>.png
// Theme: THEME=dark or THEME=light (default: the browser's own setting).
import { existsSync, mkdirSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { loadEnv } from './lib/env.mjs'

const env = loadEnv()
const base = process.argv[2] ?? 'http://localhost:5173'
const chrome = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
]

const browser = await chromium.launch({
  executablePath: chrome.find((p) => existsSync(p)) ?? chrome[0],
})
let failures = 0

const widths = (process.argv[3] ?? '375,414').split(',').map(Number)

for (const width of widths) {
  const phone = width < 768
  const dir = `${process.env.SHOTS_DIR ?? 'docs/screenshots'}/${width}`
  mkdirSync(dir, { recursive: true })
  const context = await browser.newContext({
    viewport: { width, height: phone ? 812 : width >= 1280 ? 900 : 1024 },
    deviceScaleFactor: phone ? 2 : 1,
    isMobile: phone,
    hasTouch: phone,
    geolocation: { latitude: 23.8219, longitude: 90.4262 }, // AIUB
    permissions: ['geolocation'],
  })
  // THEME=dark (or light) picks the app theme before the page loads
  if (process.env.THEME)
    await context.addInitScript((t) => localStorage.setItem('hm-theme', t), process.env.THEME)
  const page = await context.newPage()

  const shot = async (name) => {
    await page.waitForTimeout(1200) // let map tiles and data arrive
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    )
    if (overflow > 0) failures++
    await page.screenshot({ path: `${dir}/${name}.png` })
    console.log(
      `${overflow > 0 ? '✘' : '✔'} ${width}px ${name}${overflow > 0 ? `  (scrolls sideways by ${overflow}px)` : ''}`,
    )
  }

  await page.goto(`${base}/welcome`)
  await shot('01-welcome')
  await page.goto(`${base}/about`)
  await shot('09-about')

  await page.goto(`${base}/login`)
  await shot('01b-sign-in')
  // testing mode shows a notice first (src/lib/testing.ts): close it
  await page
    .getByRole('button', { name: 'I understand' })
    .click({ timeout: 4000 })
    .catch(() => {})
  // the email form is in a sheet behind the "Sign in with email" button
  await page.locator('button:has-text("with email"), input[type=email]').first().click() // laptop: a button opens the form
  await page.fill('input[type=email]', 'mitu.demo@haatmilao.test')
  await page.fill('input[type=password]', env.DEMO_PASSWORD)
  await page.click('button[type=submit]')
  await page.waitForURL(`${base}/`)
  await shot('00-home')
  await page.goto(`${base}/nearby`)
  await shot('02-nearby')

  await page.goto(`${base}/new`)
  await page.fill('#need', 'calculator lagbe 2 tar quiz er jonno, annex building e asi')
  await page.click('text=Write the request')
  await page.waitForSelector('text=Check your request', { timeout: 30000 }).catch(() => {})
  await shot('03-ask')

  const first = page.locator('a[href^="/post/"]').first()
  await page.goto(`${base}/`)
  await page.waitForTimeout(1500)
  const href = await first.getAttribute('href').catch(() => null)
  if (href) {
    await page.goto(`${base}${href}`)
    await shot('04-request')
  }

  // RELAY_POST=<post id> also shows a relay's chain (e2e-relay.mjs prints one)
  if (process.env.RELAY_POST) {
    await page.goto(`${base}/post/${process.env.RELAY_POST}`)
    await shot('08-relay')
  }

  await page.goto(`${base}/route`)
  await shot('05-my-way')
  await page.locator('text=Route Twins').first().scrollIntoViewIfNeeded().catch(() => {})
  await page.waitForTimeout(800)
  await shot('18-route-twins')
  await page.goto(`${base}/wallet`)
  await shot('06-credits')
  await page.goto(`${base}/me`)
  await shot('07-me')
  // opportunities: list, one listing, the to-let tab and the post form
  await page.goto(`${base}/opportunities`)
  await page.waitForSelector('a[href^="/opportunities/"]', { timeout: 10000 }).catch(() => {})
  await shot('11-opportunities')
  const listing = await page.locator('a.glass-lite[href^="/opportunities/"]').first().getAttribute('href').catch(() => null)
  if (listing) {
    await page.goto(`${base}${listing}`)
    await shot('12-opportunity')
  }
  await page.goto(`${base}/opportunities?kind=to_let`)
  await page.waitForTimeout(800)
  await shot('13-to-let')
  await page.goto(`${base}/opportunities/new`)
  await shot('14-post-opportunity')
  await page.goto(`${base}/spare`)
  await page.waitForTimeout(1500)
  await shot('17-spare-minutes')
  await page.goto(`${base}/history`)
  await page.waitForTimeout(1200)
  await shot('15-history')
  await page.goto(`${base}/me`)
  await page.click('text=Delete my account')
  await page.locator('text=Type DELETE to confirm').scrollIntoViewIfNeeded()
  await shot('16-delete-account') // only opens the panel; nothing is deleted
  // ASSIST=1 also opens the AI assistant and asks one question (uses one AI call per width)
  if (process.env.ASSIST) {
    await page.goto(`${base}/`)
    await page.click('[aria-label="Open Haatmilao AI"]:visible')
    await page.click('text=Help me ask for something')
    await page.waitForSelector('text=Clear', { timeout: 5000 }).catch(() => {})
    await page.waitForFunction(() => !document.querySelector('[aria-label="Thinking"]'), null, { timeout: 30000 }).catch(() => {})
    await shot('10-assistant')
  }
  await context.close()
}

await browser.close()
console.log(
  failures
    ? `\n${failures} screen(s) scroll sideways`
    : `\nNo screen scrolls sideways at ${widths.join(', ')} px`,
)
process.exit(failures ? 1 : 0)
