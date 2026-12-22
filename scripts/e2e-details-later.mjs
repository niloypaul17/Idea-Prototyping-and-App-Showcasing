// "Details later" on the live site, with a THROWAWAY account that has no birth date, mobile or city
// (what a Google sign-up looks like):
//   sign-in goes straight into the app (no profile form); the terms are recorded; Home shows the
//   "Add your mobile number and city" card, which opens Settings > Private details; saving a
//   mobile without a city works and the card goes away. The account is deleted at the end.
// Run: node scripts/e2e-details-later.mjs [base url, default https://haatmilao.vercel.app]
import { existsSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { loadEnv, demoUser } from './lib/env.mjs'

const base = process.argv[2] ?? 'https://haatmilao.vercel.app'
const env = loadEnv()
const ok = (cond, what) => {
  if (!cond) throw new Error(`FAILED: ${what}`)
  console.log(`ok  ${what}`)
}
const email = `later.test.${Date.now()}@haatmilao.test`
const temp = await demoUser(env, { email, name: 'Later Test' })
const chrome = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe']
const browser = await chromium.launch({ executablePath: chrome.find((p) => existsSync(p)) ?? chrome[0] })
try {
  const { data: before } = await temp.client.from('profile_private').select('user_id').eq('user_id', temp.id)
  ok(!before?.length, 'the new account has no private details yet')

  const page = await (await browser.newContext({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true })).newPage()
  await page.goto(`${base}/login`)
  await page.getByRole('button', { name: 'I understand' }).click({ timeout: 4000 }).catch(() => {})
  await page.locator('button:has-text("with email"), input[type=email]').first().click() // laptop: a button opens the form
  await page.fill('input[type=email]', email)
  await page.fill('input[type=password]', env.DEMO_PASSWORD)
  await page.click('button[type=submit]')
  await page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 30000 })
  await page.waitForTimeout(1500)
  ok(!page.url().includes('complete-profile'), `straight into the app (${new URL(page.url()).pathname}), no profile form`)

  const { data: after } = await temp.client.from('profile_private').select('terms_version, phone, city').eq('user_id', temp.id).single()
  ok(after?.terms_version && !after.phone && !after.city, 'the terms are recorded; mobile and city can come later')

  // Home needs a circle: join the demo one, then look for the card
  await temp.client.rpc('join_circle', { p_code: 'AIUB26' })
  await page.goto(`${base}/`)
  const card = page.getByRole('link', { name: /Add your mobile number and city/ })
  await card.waitFor({ timeout: 20000 })
  ok(true, 'Home asks for the mobile number and city')
  await card.click()
  await page.waitForURL(/\/settings/)
  const phone = page.locator('input[type=tel]')
  await phone.waitFor()
  for (const [box, v] of [['day', '01'], ['month', '05'], ['year', '2009']]) await page.getByLabel(`Date of birth: ${box}`).fill(v) // 17: allowed now (13 or older)
  await phone.fill(`17${String(Date.now()).slice(-8)}`)
  await phone.blur()
  await page.getByRole('button', { name: 'Save details' }).click()
  await page.waitForTimeout(2500)
  const { data: saved } = await temp.client.from('profile_private').select('phone, city, birth_date').eq('user_id', temp.id).single()
  ok(saved?.phone?.startsWith('+88017') && saved.city === null && saved.birth_date === '2009-05-01',
    'a 17-year-old saves a mobile with no city')
  await page.goto(`${base}/`)
  await page.waitForTimeout(2500)
  ok(!(await page.getByRole('link', { name: /Add your mobile/ }).count()), 'the card is gone once the mobile is added')
  console.log('\nAll "details later" checks passed.')
} finally {
  await browser.close()
  const res = await temp.client.functions.invoke('delete-account', { body: { confirm: 'DELETE' } })
  console.log(res.error ? `could not delete ${email}: ${res.error.message}` : `deleted the throwaway account ${email}`)
}
