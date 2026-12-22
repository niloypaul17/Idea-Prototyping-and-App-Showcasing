// Plays one daily game through the real screens on the live site, as the demo user Mitu, and saves a
// screenshot of the result sheet. Checks the whole path: game screen -> games Edge Function -> result.
// Run: node scripts/play-ui.mjs <base url> <game id> <out.png> [demo name, default mitu]
//   Also counts the answers sent to the server: a finished game must send exactly one.
//   safe-or-not answers "Safe" every time; twin-trails tries pairs until all match; the others play
//   today's puzzle well, worked out from the same shared rules the app and the server use.
import { existsSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { loadEnv } from './lib/env.mjs'
import { GAMES } from '../supabase/functions/_shared/games/index.ts'
import { dailySeed, dhakaDay } from '../supabase/functions/_shared/games/core.ts'
import { BEST } from './lib/game-answers.mjs'

const [base, game, out, who = 'mitu'] = process.argv.slice(2)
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
await page.locator('button:has-text("with email"), input[type=email]').first().click() // laptop: a button opens the form
await page.fill('input[type=email]', `${who}.demo@haatmilao.test`)
await page.fill('input[type=password]', env.DEMO_PASSWORD)
await page.click('button[type=submit]')
await page.waitForURL(`${base}/`)
let sent = 0
page.on('request', (r) => r.method() === 'POST' && r.url().includes('/functions/v1/games') && sent++)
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
} else if (game in BEST) {
  // today's puzzle (a practice puzzle would differ: then the play is checked, the score just isn't perfect)
  const puzzle = GAMES[game].make(dailySeed(game, dhakaDay()))
  const answer = BEST[game](puzzle)
  if (game === 'relay-rush') {
    for (const id of answer) await page.getByRole('button').filter({ hasText: puzzle.riders[id].name }).click()
    await page.getByRole('button', { name: /Send the parcel/ }).click()
  } else if (game === 'spare-dash') {
    for (const id of answer) await page.getByRole('button', { name: `${puzzle.tasks[id].title}: ` }).click()
    await page.getByRole('button', { name: /^Done/ }).click()
  } else if (game === 'how-far') {
    for (const km of answer) {
      await page.locator('#km').fill(String(Math.min(25, Math.max(0.5, km))))
      await page.getByRole('button', { name: 'Guess', exact: true }).click()
      await page.getByRole('button', { name: /Next round|See my score/ }).click()
    }
  } else if (game === 'handshake-beat') {
    // press Start and schedule a tap on every beat (a little off, like a person) from that same moment
    await page.evaluate((beats) => {
      const stage = document.querySelector('button[aria-label="Tap when the hands meet"]')
      const start = [...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Start')
      start.click()
      beats.forEach((b, i) =>
        setTimeout(() => stage.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })), b + (i % 2 ? 25 : -20)),
      )
    }, puzzle.beats)
    await page.getByRole('button', { name: 'See my score' }).click({ timeout: puzzle.endMs + 5000 })
  }
} else throw new Error(`no auto-play for ${game}`)

await page.getByRole('dialog', { name: 'Result' }).waitFor({ timeout: 15000 })
await page.waitForTimeout(600)
await page.screenshot({ path: out })
await page.waitForTimeout(3000) // anything sent twice would show up here
console.log(await page.getByRole('dialog', { name: 'Result' }).innerText())
console.log(`answers sent to the server: ${sent}`)
if (sent > 1) process.exitCode = 1
await browser.close()
