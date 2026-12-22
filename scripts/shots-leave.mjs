// Frames of the sign-out animation (LeaveOverlay): node scripts/shots-leave.mjs <base> <out dir>
// Signs in as Mitu (demo), taps Sign out on Me, and saves a picture every 300 ms.
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { loadEnv } from './lib/env.mjs'

const env = loadEnv()
const [base = 'https://haatmilao.vercel.app', out = 'shots-leave'] = process.argv.slice(2)
mkdirSync(out, { recursive: true })
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' })
for (const [w, h] of [[390, 844], [1440, 900]]) {
  const page = await browser.newPage({ viewport: { width: w, height: h } })
  await page.goto(`${base}/login`)
  await page.locator('button:has-text("with email"), input[type=email]').first().click() // laptop: a button opens the form
  await page.fill('input[type=email]', 'mitu.demo@haatmilao.test')
  await page.fill('input[type=password]', env.DEMO_PASSWORD)
  await page.click('button[type=submit]')
  await page.waitForURL(`${base}/`)
  await page.goto(`${base}/me`)
  await page.waitForTimeout(1500)
  await page.click('text=Sign out')
  const t0 = Date.now()
  for (let i = 0; i < 12; i++) {
    await page.screenshot({ path: `${out}/${w}-${String(i).padStart(2, '0')}.png` })
    await page.waitForTimeout(Math.max(0, 300 * (i + 1) - (Date.now() - t0)))
  }
  console.log(`✔ ${w}px: ended on ${new URL(page.url()).pathname}`)
  await page.close()
}
await browser.close()
