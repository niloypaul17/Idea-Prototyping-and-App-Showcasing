// Final site check on the live app (or the build with "dist"):
//   1. load time of the welcome page on a phone with a "fast 3G / slow 4G" connection (goal: under 3 s)
//   2. every in-app link on the public pages and the main signed-in pages opens a real page
//      (not "This page took another road"), and outside links answer
//   3. no sideways scroll at 375, 414, 768, 1024 and 1440 px, and after turning the phone (844x390)
// Run: node scripts/check-site.mjs [base url | dist]   (BROWSER=edge to use Microsoft Edge)
import { existsSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { loadEnv } from './lib/env.mjs'
import { DIST_BASE, serveDist } from './lib/dist.mjs'

const fromDist = process.argv[2] === 'dist'
const base = fromDist ? DIST_BASE : (process.argv[2] ?? 'https://haatmilao.vercel.app')
const env = loadEnv()
const problems = []
// BROWSER=edge runs the same checks in Microsoft Edge
const chrome = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe']
if (process.env.BROWSER === 'edge') chrome.reverse()
const browser = await chromium.launch({ executablePath: chrome.find((p) => existsSync(p)) ?? chrome[0] })

try {
  // ---- 1. load time on a slow phone connection, first visit (nothing cached) ----
  {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, serviceWorkers: 'block' })
    if (fromDist) await serveDist(context)
    const page = await context.newPage()
    const cdp = await context.newCDPSession(page)
    // about 1.6 Mbit/s down, 750 kbit/s up, 150 ms delay (Lighthouse's "slow 4G")
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 1.6e6 / 8, uploadThroughput: 750e3 / 8 })
    const t0 = Date.now()
    await page.goto(`${base}/welcome`, { waitUntil: 'load' })
    const loadMs = Date.now() - t0
    const paint = await page.evaluate(
      () =>
        new Promise((done) => {
          new PerformanceObserver((l) => {
            const e = l.getEntries().at(-1)
            done(Math.round(e.startTime))
          }).observe({ type: 'largest-contentful-paint', buffered: true })
          setTimeout(() => done(-1), 3000)
        }),
    )
    const bytes = await page.evaluate(() => performance.getEntriesByType('resource').reduce((n, r) => n + (r.transferSize || 0), 0))
    console.log(`load: page ready in ${loadMs} ms, main content painted at ${paint} ms, ${Math.round(bytes / 1024)} KB downloaded (slow 4G)`)
    if (paint < 0 || paint > 3000) problems.push(`main content painted at ${paint} ms on slow 4G`)
    await context.close()
  }

  // ---- 2. links ----
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' })
  if (fromDist) await serveDist(context)
  const page = await context.newPage()
  const pages = ['/welcome', '/about', '/terms', '/privacy', '/contact', '/login']
  const seen = new Set()
  const outside = new Set()
  const collect = async () => {
    for (const href of await page.locator('a[href]').evaluateAll((as) => as.map((a) => a.href))) {
      const u = new URL(href)
      if (u.origin === new URL(base).origin) seen.add(u.pathname)
      else if (u.protocol.startsWith('http')) outside.add(u.href)
    }
  }
  for (const p of pages) {
    await page.goto(base + p)
    await page.waitForTimeout(900)
    await collect()
  }
  // signed in: the main pages
  await page.goto(`${base}/login`)
  await page.getByRole('button', { name: 'I understand' }).click({ timeout: 4000 }).catch(() => {})
  await page.locator('button:has-text("with email"), input[type=email]').first().click() // laptop: a button opens the form
  await page.fill('input[type=email]', 'mitu.demo@haatmilao.test')
  await page.fill('input[type=password]', env.DEMO_PASSWORD)
  await page.click('button[type=submit]')
  await page.waitForURL(`${base}/`)
  await page.evaluate(() => {
    for (const k of Object.keys(localStorage))
      if (k.startsWith('sb-')) {
        const id = JSON.parse(localStorage.getItem(k) ?? '{}')?.user?.id
        if (id) localStorage.setItem(`hm-permissions-asked:${id}`, '1')
      }
  })
  for (const p of ['/', '/nearby', '/route', '/wallet', '/me', '/settings', '/opportunities', '/tours', '/games', '/history', '/notifications']) {
    seen.add(p)
    await page.goto(base + p)
    await page.waitForTimeout(1200)
    await collect()
  }
  let opened = 0
  for (const p of [...seen].sort()) {
    await page.goto(base + p)
    await page.waitForTimeout(700)
    const lost = await page.getByText('This page took another road').count()
    if (lost) problems.push(`link to ${p} opens the "not found" page`)
    opened++
  }
  console.log(`links: ${opened} app pages opened`)
  for (const href of outside) {
    if (/tile\.openstreetmap|supabase\.co|^https:\/\/haatmilao/.test(href)) continue
    const r = await fetch(href, { method: 'GET', redirect: 'follow' }).catch(() => null)
    const status = r?.status ?? 'no answer'
    console.log(`outside link ${href}: ${status}`)
    if (!r || r.status >= 400) problems.push(`outside link ${href} answered ${status}`)
  }

  // ---- 3. sizes and rotation ----
  for (const [w, h] of [[375, 812], [414, 896], [768, 1024], [1024, 768], [1440, 900], [844, 390]]) {
    await page.setViewportSize({ width: w, height: h })
    for (const p of ['/', '/route', '/settings', '/tours', '/welcome']) {
      await page.goto(base + p)
      await page.waitForTimeout(800)
      const extra = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
      if (extra > 0) problems.push(`${p} scrolls sideways by ${extra}px at ${w}x${h}`)
    }
  }
  console.log('sizes: 375, 414, 768, 1024, 1440 and turned phone (844x390) checked on 5 pages')
  await context.close()
} finally {
  await browser.close()
}
console.log(problems.length ? `\nPROBLEMS:\n- ${problems.join('\n- ')}` : '\nAll site checks passed.')
process.exitCode = problems.length ? 1 : 0
