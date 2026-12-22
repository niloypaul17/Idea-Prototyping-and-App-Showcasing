// Live check of the upload page as a person would use it: pick files, send, see "waiting for review". Cleans up.
// Run: node scripts/e2e-game-upload-ui.mjs  (password sign-in only)
import { existsSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { loadEnv, demoUser } from './lib/env.mjs'
const env = loadEnv(), BASE = 'https://haatmilao.vercel.app'
const chrome = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe']
const browser = await chromium.launch({ executablePath: chrome.find((p) => existsSync(p)) ?? chrome[0] })
const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })).newPage()
await page.goto(`${BASE}/login`)
await page.getByRole('button', { name: 'I understand' }).click({ timeout: 4000 }).catch(() => {})
await page.locator('button:has-text("with email"), input[type=email]').first().click() // laptop: a button opens the form
await page.fill('input[type=email]', 'rafi.demo@haatmilao.test')
await page.fill('input[type=password]', env.DEMO_PASSWORD)
await page.click('button[type=submit]')
await page.waitForURL(`${BASE}/`)
await page.goto(`${BASE}/games/new`)
await page.getByRole('button', { name: 'Not now' }).click({ timeout: 3000 }).catch(() => {})
await page.fill('input[required]', 'Upload UI Test')
const inputs = page.locator('input[type=file]')
await inputs.nth(0).setInputFiles('demo-games/firefly-jar.html')
await inputs.nth(1).setInputFiles('demo-games/cover.png')
await inputs.nth(2).setInputFiles(['demo-games/screenshot-phone.png', 'demo-games/cover.png'])
await page.waitForTimeout(500)
await page.screenshot({ path: 'shots-v2/upload-form-390.png', fullPage: true })
await page.getByRole('button', { name: /Send for review/ }).click()
await page.waitForURL(/\/games\/g\//, { timeout: 30000 })
const waiting = await page.getByText(/Waiting for review/).first().waitFor({ timeout: 10000 }).then(() => true).catch(() => false)
console.log(waiting ? '✔ uploaded and waiting for review' : '✘ no review notice')
const id = page.url().split('/').pop()
const u = await demoUser(env, { email: 'rafi.demo@haatmilao.test', name: 'Rafi' })
await u.client.rpc('delete_game', { p_id: id })
await browser.close()
process.exit(waiting ? 0 : 1)
