// Plays one daily game through the real screens on the live site, as the demo user Mitu, and saves a
// screenshot of the result sheet. Checks the whole path: game screen -> games Edge Function -> result.
// Run: node scripts/play-ui.mjs <base url> <game id> <out.png>
//   Supported: safe-or-not (answers "Safe" every time), twin-trails (tries pairs until all match).
import { existsSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { loadEnv } from './lib/env.mjs'

const [base, game, out] = process.argv.slice(2)
if (!base || !game || !out) throw new Error('usage: node scripts/play-ui.mjs <base url> <game id> <out.png>')
const env = loadEnv()
const chrome = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
]
const browser = await chromium.launch({ executablePath: chrome.find((p) => existsSync(p)) ?? chrome[0] })
const context = await browser.newContext({ viewport: { width: 375, height: 812 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })
const page = await context.newPage()

await page.goto(`${base}/login`)
await page.getByRole('button', { name: 'I understand' }).click({ timeout: 4000 }).catch(() => {})
await page.getByRole('button', { name: /with email/ }).click()
await page.fill('input[type=email]', 'mitu.demo@haatmilao.test')
await page.fill('input[type=password]', env.DEMO_PASSWORD)
await page.click('button[type=submit]')
await page.waitForURL(`${base}/`)
await page.goto(`${base}/games/${game}`)
await page.waitForTimeout(2500)

if (game === 'safe-or-not') {
  for (let i = 0; i < 5; i++) {
    await page.getByRole('button', { name: 'Safe', exact: true }).click()
    await page.getByRole('button', { name: /Next situation|See my score/ }).click()
  }
} else if (game === 'twin-trails') {
  // keep the first face-down card, try each other face-down card with it until they match
  const cards = page.locator('ul li button')
  const isDown = async (i) => /face down/.test((await cards.nth(i).getAttribute('aria-label')) ?? '')
  const total = await cards.count()
  for (let a = 0; a < total; a++) {
    if (!(await isDown(a))) continue
    for (let b = a + 1; b < total; b++) {
      if (!(await isDown(b))) continue
      await cards.nth(a).click()
      await cards.nth(b).click()
      await page.waitForTimeout(1000) // not twins turn back after 850 ms; twins stay up
      if (!(await isDown(a))) break
    }
  }
} else throw new Error(`no auto-play for ${game}`)

await page.getByRole('dialog', { name: 'Result' }).waitFor({ timeout: 15000 })
await page.waitForTimeout(600)
await page.screenshot({ path: out })
console.log(await page.getByRole('dialog', { name: 'Result' }).innerText())
await browser.close()
