// Live check: Settings > Download my data asks for the password, refuses a wrong one, and downloads a valid PDF.
// Run: node scripts/data-pdf-check.mjs   (demo user, password login: no email is sent)
import { existsSync, readFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { loadEnv } from './lib/env.mjs'
const base = 'https://haatmilao.vercel.app'
const env = loadEnv()
const chrome = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe']
const browser = await chromium.launch({ executablePath: chrome.find((p) => existsSync(p)) ?? chrome[0] })
const page = await (await browser.newContext({ viewport: { width: 414, height: 900 }, acceptDownloads: true })).newPage()
await page.goto(`${base}/login`)
await page.getByRole('button', { name: 'I understand' }).click({ timeout: 4000 }).catch(() => {})
await page.locator('button:has-text("with email"), input[type=email]').first().click() // laptop: a button opens the form
await page.fill('input[type=email]', 'mitu.demo@haatmilao.test')
await page.fill('input[type=password]', env.DEMO_PASSWORD)
await page.click('button[type=submit]')
await page.waitForURL(`${base}/`)
await page.goto(`${base}/settings`)
await page.getByRole('button', { name: 'Download my data as a PDF' }).click()
await page.fill('#data-pw', 'wrong-password-123')
await page.getByRole('button', { name: 'Download PDF' }).click()
await page.getByText('That is not your password').waitFor({ timeout: 8000 })
console.log('wrong password refused: ok')
await page.fill('#data-pw', env.DEMO_PASSWORD)
const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), page.getByRole('button', { name: 'Download PDF' }).click()])
const path = process.env.OUT ?? 'data.pdf'
await dl.saveAs(path)
const buf = readFileSync(path)
console.log('file name:', dl.suggestedFilename(), '| size:', buf.length, '| starts with %PDF:', buf.subarray(0, 5).toString() === '%PDF-', '| ends with %%EOF:', buf.subarray(-5).toString() === '%%EOF')
await browser.close()
