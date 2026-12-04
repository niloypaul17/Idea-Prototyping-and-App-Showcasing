// Live check of Tours: node scripts/e2e-tours.mjs <base> <out dir>
// Mitu plans a tour, adds a plan item, a checklist item and a cost, screenshots each tab at
// 390 and 1440 px, opens the invite link as Rafi (preview only, no join), then deletes the tour.
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { loadEnv } from './lib/env.mjs'

const env = loadEnv()
const [base = 'https://haatmilao.vercel.app', out = 'shots-tours'] = process.argv.slice(2)
mkdirSync(out, { recursive: true })
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' })

async function signIn(page, who) {
  await page.goto(`${base}/login`)
  await page.getByRole('button', { name: /with email/ }).click() // the form is in a sheet
  await page.fill('input[type=email]', `${who}.demo@haatmilao.test`)
  await page.fill('input[type=password]', env.DEMO_PASSWORD)
  await page.click('button[type=submit]')
  await page.waitForURL(`${base}/`)
}

const tomorrow = new Date(Date.now() + 30 * 3600e3).toISOString().slice(0, 10)
const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
let tourUrl = ''
try {
  await signIn(page, 'mitu')
  await page.waitForTimeout(1200)
  await page.screenshot({ path: `${out}/home-390.png`, fullPage: true })
  await page.locator('.dash-quick a[href="/tours"]').click()
  await page.waitForURL(`${base}/tours`)
  await page.waitForTimeout(800)
  await page.screenshot({ path: `${out}/list-390.png` })
  await page.click('text=Plan a tour')
  await page.fill('input[placeholder="Sajek weekend"]', 'E2E test tour')
  await page.fill('input[placeholder="Sajek Valley"]', 'Sajek Valley')
  const dates = page.locator('input[type=date]')
  await dates.nth(0).fill(tomorrow)
  await dates.nth(1).fill(tomorrow)
  await page.screenshot({ path: `${out}/new-390.png`, fullPage: true })
  await page.click('button:has-text("Create tour")')
  await page.waitForURL(/\/tours\/[0-9a-f-]{36}$/)
  tourUrl = page.url()

  await page.fill('input[placeholder="Bus leaves from Kalabagan"]', 'Bus leaves from Kalabagan')
  await page.fill('input[aria-label=Time]', '07:30')
  await page.click('button:has-text("Add")')
  await page.waitForSelector('text=07:30')
  await page.screenshot({ path: `${out}/plan-390.png`, fullPage: true })

  await page.click('role=tab[name=Checklist]')
  await page.fill('input[placeholder="Power bank"]', 'Power bank')
  await page.click('button:has-text("Add")')
  await page.waitForSelector('role=checkbox[name="Power bank"]')
  await page.click('role=checkbox[name="Power bank"]')
  await page.waitForTimeout(800)
  await page.screenshot({ path: `${out}/check-390.png`, fullPage: true })

  await page.click('role=tab[name=Costs]')
  await page.fill('input[placeholder="Bus tickets"]', 'Bus tickets')
  await page.fill('input[aria-label="Amount in taka"]', '1200')
  await page.click('button:has-text("Add")')
  await page.waitForSelector('text=Who paid what')
  await page.screenshot({ path: `${out}/costs-390.png`, fullPage: true })

  await page.click('role=tab[name=People]')
  await page.waitForTimeout(500)
  await page.screenshot({ path: `${out}/people-390.png`, fullPage: true })
  const code = (await page.locator('.font-mono.tracking-\\[0\\.2em\\]').first().textContent()).trim()
  console.log(`✔ tour made, code ${code}`)

  // wide screen, same tour
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.click('role=tab[name=Plan]')
  await page.waitForTimeout(600)
  await page.screenshot({ path: `${out}/plan-1440.png` })
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)
  console.log(`✔ 1440 px, horizontal scroll: ${overflow}`)

  // Rafi opens the invite link: sees the preview, does not join
  const rafi = await browser.newPage({ viewport: { width: 390, height: 844 } })
  await signIn(rafi, 'rafi')
  await rafi.goto(`${base}/tours/join/${code}`)
  await rafi.waitForSelector('text=Join this tour')
  await rafi.screenshot({ path: `${out}/join-390.png` })
  const narrow = await rafi.evaluate(() => document.documentElement.scrollWidth > innerWidth)
  console.log(`✔ invite preview shown to Rafi, horizontal scroll: ${narrow}`)
  // and he can't open the tour itself without joining
  await rafi.goto(tourUrl)
  await rafi.waitForSelector('text=Tour not found')
  console.log('✔ non-member sees "Tour not found"')
  await rafi.close()
} finally {
  // clean up: Mitu deletes the test tour
  if (tourUrl) {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto(tourUrl)
    await page.click('role=tab[name=People]')
    await page.click('button:has-text("Delete tour")')
    await page.click('button:has-text("Delete tour")')
    await page.waitForURL(`${base}/tours`)
    console.log('✔ test tour deleted')
  }
  await browser.close()
}
