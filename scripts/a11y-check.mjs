// Accessibility scan of the live app with axe-core (free, MIT). Signs in as the demo user, opens each screen at 375 px
// in light and dark, prints every WCAG A/AA problem (and colour contrast) once per rule and screen.
// Run: node scripts/a11y-check.mjs [base url]
import { existsSync, readFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { loadEnv } from './lib/env.mjs'

const base = process.argv[2] ?? 'https://haatmilao.vercel.app'
const env = loadEnv()
const axeSource = readFileSync('node_modules/axe-core/axe.min.js', 'utf8')
const chrome = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe']
const browser = await chromium.launch({ executablePath: chrome.find((p) => existsSync(p)) ?? chrome[0] })
const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, bypassCSP: true, isMobile: true, hasTouch: true })
const page = await ctx.newPage()
await page.goto(`${base}/login`)
await page.getByRole('button', { name: 'I understand' }).click({ timeout: 4000 }).catch(() => {})
await page.locator('button:has-text("with email"), input[type=email]').first().click() // laptop: a button opens the form
await page.fill('input[type=email]', 'mitu.demo@haatmilao.test')
await page.fill('input[type=password]', env.DEMO_PASSWORD)
await page.click('button[type=submit]')
await page.waitForURL(`${base}/`)
await page.evaluate(() => {
  const k = Object.keys(localStorage).find((x) => /^sb-.*-auth-token$/.test(x))
  const id = k && JSON.parse(localStorage.getItem(k) ?? '{}')?.user?.id
  if (id) localStorage.setItem(`hm-permissions-asked:${id}`, '1')
})
const routes = ['/', '/nearby', '/new', '/games', '/games/mine', '/games/new', '/events', '/events/new', '/opportunities', '/to-let', '/messages', '/people', '/me', '/wallet', '/route', '/settings', '/settings/profile', '/settings/personal', '/settings/sign-in', '/settings/cv', '/settings/notifications', '/settings/look', '/settings/permissions', '/settings/privacy', '/settings/blocked', '/settings/messages', '/settings/data', '/stay', '/about', '/privacy', '/terms', '/cookies', '/contact', '/no-such-page']
const seen = new Map()
for (const theme of ['light', 'dark']) {
  await page.evaluate((t) => localStorage.setItem('hm-theme', t), theme)
  for (const r of routes) {
    await page.goto(base + r)
    await page.locator('h1').first().waitFor({ timeout: 8000 }).catch(() => {}) // the page's own title: it has loaded
    await page.waitForTimeout(1200)
    await page.addScriptTag({ content: axeSource })
    const res = await page.evaluate(() => axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'best-practice'] }))
    for (const v of res.violations) {
      const key = `${v.id} | ${r} | ${theme}`
      seen.set(key, `${v.impact} ${v.nodes.length}x: ${v.nodes.slice(0, 2).map((n) => n.target.join(' ')).join(' ; ')}`)
    }
  }
}
for (const [k, v] of [...seen].sort()) console.log(k, '->', v)
console.log(`${seen.size} findings`)
await browser.close()
