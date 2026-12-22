// My way "Your week", checked in a real browser: Mitu gets 3 finished trips from the last days
// (walk, rickshaw, bus; not active, so nobody is matched with them), the card shows the right km
// with the bars, then the trips are deleted again.
// Run: node scripts/e2e-way-stats.mjs [base url, default https://haatmilao.vercel.app | dist]
import { existsSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { loadEnv, demoUser } from './lib/env.mjs'
import { DIST_BASE, serveDist } from './lib/dist.mjs'

const fromDist = process.argv[2] === 'dist'
const base = fromDist ? DIST_BASE : (process.argv[2] ?? 'https://haatmilao.vercel.app')
const env = loadEnv()
const { client: mitu, id: mituId } = await demoUser(env, { email: 'mitu.demo@haatmilao.test', name: 'Mitu Rahman' })
const ok = (cond, what) => {
  if (!cond) throw new Error(`FAILED: ${what}`)
  console.log(`ok  ${what}`)
}
const hoursAgo = (h) => new Date(Date.now() - h * 3600e3).toISOString()
// Kuril bus stop to Banani: about 3.3 km in a straight line
const leg = { from_label: 'Kuril', from_lat: 23.8203, from_lng: 90.4219, to_label: 'Banani', to_lat: 23.7937, to_lng: 90.4066, active: false }
const { data: made, error } = await mitu
  .from('trips')
  .insert([
    { ...leg, mode: 'walk', leaves_at: hoursAgo(2) },
    { ...leg, mode: 'rickshaw', leaves_at: hoursAgo(26) },
    { ...leg, mode: 'bus', leaves_at: hoursAgo(50) },
  ])
  .select('id')
if (error) throw error

const chrome = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe']
const browser = await chromium.launch({ executablePath: chrome.find((p) => existsSync(p)) ?? chrome[0] })
try {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' })
  if (fromDist) await serveDist(context)
  const page = await context.newPage()
  page.on('pageerror', (e) => console.log(`  [page error] ${e.message}`))
  await page.goto(`${base}/login`)
  await page.getByRole('button', { name: 'I understand' }).click({ timeout: 4000 }).catch(() => {})
  await page.locator('button:has-text("with email"), input[type=email]').first().click() // laptop: a button opens the form
  await page.fill('input[type=email]', 'mitu.demo@haatmilao.test')
  await page.fill('input[type=password]', env.DEMO_PASSWORD)
  await page.click('button[type=submit]')
  await page.waitForURL(`${base}/`)
  await page.evaluate((id) => localStorage.setItem(`hm-permissions-asked:${id}`, '1'), mituId)
  await page.goto(`${base}/route`)
  const card = page.locator('section[aria-labelledby="way-week"]')
  await card.waitFor({ timeout: 20000 })
  await page.waitForTimeout(1300) // numbers count up, bars grow
  const text = await card.innerText()
  // other trips of Mitu's from this week may add to the total, so check what these three add
  const walked = Number(text.match(/Walked\s+([\d.]+) km/)?.[1])
  const ride = Number(text.match(/Rickshaw or cycle\s+([\d.]+) km/)?.[1])
  const bus = Number(text.match(/Bus\s+([\d.]+) km/)?.[1])
  ok(walked >= 3.3 && ride >= 3.3 && bus >= 3.3, `km per way of travelling shown (walked ${walked}, rickshaw ${ride}, bus ${bus})`)
  ok(/kg CO2 saved/.test(text), 'CO2 saved next to going by car is shown')
  const bars = await card.locator('[role=img] > div > div').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height))
  ok(bars.length === 7 && bars[6] > bars[0], 'seven day bars, today taller than a day without trips')
  ok(/Kuril to Banani/.test(text), 'latest trips are listed')
  await card.scrollIntoViewIfNeeded()
  await page.screenshot({ path: `${process.env.TEMP ?? '.'}/way-stats.png` })
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)
  ok(!overflow, 'no sideways scroll at 390 px')
  console.log('\nAll My way stats checks passed.')
} finally {
  await mitu.from('trips').delete().in('id', made.map((t) => t.id))
  await browser.close()
}
