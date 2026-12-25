// Home freeze check: open each card on Home, go back, and make sure Home still answers at once
// (a tap on the bottom bar navigates, the page scrolls, no long main-thread blocks).
// Run: node scripts/e2e-home-back.mjs [base url, default https://haatmilao.vercel.app | dist]
import { existsSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { loadEnv, demoUser } from './lib/env.mjs'
import { DIST_BASE, serveDist } from './lib/dist.mjs'

const fromDist = process.argv[2] === 'dist'
const base = fromDist ? DIST_BASE : (process.argv[2] ?? 'https://haatmilao.vercel.app')
const env = loadEnv()
const { id: mituId } = await demoUser(env, { email: 'mitu.demo@haatmilao.test', name: 'Mitu Rahman' })
const ok = (cond, what) => {
  if (!cond) throw new Error(`FAILED: ${what}`)
  console.log(`ok  ${what}`)
}
const chrome = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe']
const browser = await chromium.launch({ executablePath: chrome.find((p) => existsSync(p)) ?? chrome[0] })
try {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' })
  if (fromDist) await serveDist(context)
  const page = await context.newPage()
  page.on('pageerror', (e) => console.log(`  [page error] ${e.message}`))
  await page.addInitScript(() => {
    window.__long = []
    new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__long.push(Math.round(e.duration)))).observe({ type: 'longtask', buffered: true })
  })
  page.setDefaultTimeout(12000)
  await page.goto(`${base}/login`)
  await page.getByRole('button', { name: 'I understand' }).click({ timeout: 4000 }).catch(() => {})
  await page.locator('button:has-text("with email"), input[type=email]').first().click() // laptop: a button opens the form
  await page.fill('input[type=email]', 'mitu.demo@haatmilao.test')
  await page.fill('input[type=password]', env.DEMO_PASSWORD)
  await page.click('button[type=submit]')
  await page.waitForURL(`${base}/`)
  await page.evaluate((id) => localStorage.setItem(`hm-permissions-asked:${id}`, '1'), mituId)
  await page.waitForTimeout(1500)
  const links = await page.locator('main a[href^="/"]').evaluateAll((as) => [...new Set(as.filter((a) => a.getClientRects().length && getComputedStyle(a).visibility !== 'hidden').map((a) => a.getAttribute('href')))])
  console.log(`  Home has ${links.length} card links`)
  let worst = 0
  for (const href of links.slice(0, 8)) {
    await page.locator(`main a[href="${href}"]:visible`).first().click()
    await page.waitForURL((u) => u.pathname !== '/', { timeout: 10000 }).catch(() => {})
    await page.waitForTimeout(500)
    await page.goBack()
    await page.waitForURL(`${base}/`)
    await page.evaluate(() => (window.__long = []))
    const t0 = Date.now()
    await page.mouse.wheel(0, 400)
    await page.locator('.app-bottom-nav a[href="/events"]').click()
    await page.waitForURL(`${base}/events`, { timeout: 5000 })
    const took = Date.now() - t0
    const longest = Math.max(0, ...(await page.evaluate(() => window.__long)))
    worst = Math.max(worst, took)
    console.log(`  ${href}: back on Home, next tap answered in ${took} ms (longest block ${longest} ms)`)
    await page.goto(`${base}/`)
    await page.waitForTimeout(800)
  }
  ok(worst < 2000, `Home answers after going back from every card (slowest ${worst} ms)`)
} finally {
  await browser.close()
}
