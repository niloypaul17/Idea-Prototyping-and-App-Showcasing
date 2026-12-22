// Screenshots of the signed-out screens: sign-up form (empty, with errors, filled), sign-in,
// forgot password, contact and 404. Reports sideways scroll and browser errors.
// Laptop layout only (phones have one page: scripts/shot-welcome.mjs).
// Run: node scripts/shot-auth.mjs <base url> <out folder> [width]
import { existsSync, mkdirSync } from 'node:fs'
import { chromium } from 'playwright-core'

const [base = 'https://haatmilao.vercel.app', out = 'shots', w = '1280'] = process.argv.slice(2)
const width = Number(w)
mkdirSync(out, { recursive: true })
const chrome = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe']
const browser = await chromium.launch({ executablePath: chrome.find((p) => existsSync(p)) ?? chrome[0] })
const context = await browser.newContext({ viewport: { width, height: 812 }, deviceScaleFactor: 2, isMobile: width < 768, hasTouch: width < 768 })
const page = await context.newPage()
const problems = []
page.on('console', (m) => m.type() === 'error' && problems.push(m.text()))
page.on('pageerror', (e) => problems.push(e.message))
const sideways = async (name) => {
  const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
  if (over > 0) problems.push(`${name}: scrolls sideways by ${over}px`)
}
const shot = async (name) => {
  await sideways(name)
  await page.screenshot({ path: `${out}/${name}-${width}.png` })
}

await page.goto(`${base}/login?mode=signup`)
await page.getByRole('button', { name: /with email/ }).click()
await page.waitForTimeout(900)
await shot('signup-empty')

const sheet = page.locator('.auth-sheet')
await sheet.getByLabel('Full name').fill('A')
await sheet.getByLabel('Email', { exact: true }).fill('mitu@gmail')
await sheet.getByLabel('Date of birth').fill('2015-01-01')
await sheet.locator('.phone-input').fill('1212')
await sheet.getByLabel('City').fill('Dhak')
await sheet.getByLabel('Password', { exact: true }).fill('abc')
await sheet.getByLabel('Confirm password').fill('abd')
await sheet.getByLabel('Full name').click()
await page.waitForTimeout(400)
await shot('signup-errors')
await sheet.locator('.form-error').first().scrollIntoViewIfNeeded()
await page.evaluate(() => document.querySelector('.auth-sheet').scrollTo(0, 99999))
await page.waitForTimeout(300)
await shot('signup-errors-bottom')

await sheet.getByLabel('Full name').fill('Mitu Rahman')
await sheet.getByLabel('Email', { exact: true }).fill('mitu@gmail.com')
await sheet.getByLabel('Date of birth').fill('2000-05-05')
await sheet.locator('.phone-input').fill('01712345678')
await sheet.getByLabel('City').fill('Syl')
await page.waitForTimeout(300)
await shot('signup-city-list')
await page.locator('.city-list li').first().click()
await sheet.getByLabel('Password', { exact: true }).fill('Haat#milao26')
await sheet.getByLabel('Confirm password').fill('Haat#milao26')
await sheet.getByLabel('Confirm password').blur()
await page.evaluate(() => document.querySelector('.auth-sheet').scrollTo(0, 99999))
await page.waitForTimeout(400)
await shot('signup-filled')

await page.goto(`${base}/login`)
await page.getByRole('button', { name: /with email/ }).click()
await page.waitForTimeout(900)
await sheet.locator('input[autocomplete=current-password]').fill('secret')
await page.getByRole('button', { name: 'Show password' }).click()
await page.waitForTimeout(500)
await shot('signin-eye')
await page.getByRole('button', { name: 'Forgot password?' }).click()
await page.waitForTimeout(500)
await shot('forgot')

await page.goto(`${base}/contact`)
await page.waitForTimeout(1200)
await shot('contact')
await page.goto(`${base}/no-such-page`)
await page.waitForTimeout(1200)
await shot('404')
await page.goto(`${base}/welcome`)
await page.waitForTimeout(2500)
await shot('welcome')
await page.evaluate(() => scrollTo(0, 99999))
await page.waitForTimeout(800)
await shot('welcome-bottom')

console.log(problems.length ? problems.join('\n') : 'no problems')
await browser.close()
