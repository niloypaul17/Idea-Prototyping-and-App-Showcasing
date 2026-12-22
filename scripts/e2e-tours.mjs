// Live check of Tours: node scripts/e2e-tours.mjs <base> <out dir>
// Mitu plans a tour (destination from the Bangladesh list), then in the chat's panels adds a plan item,
// a checklist item and a cost, screenshots them at 390 and 1440 px, opens the invite link as Rafi
// (preview only, no join), then deletes the tour from People.
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { loadEnv, demoUser } from './lib/env.mjs'

const env = loadEnv()
const [base = 'https://haatmilao.vercel.app', out = 'shots-tours'] = process.argv.slice(2)
mkdirSync(out, { recursive: true })
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' })

async function signIn(page, who) {
  await page.addInitScript(() => ['welcome', 'signin'].forEach((p) => sessionStorage.setItem('haatmilao.testing-notice.' + p, '1')))
  await page.goto(`${base}/login`)
  await page.locator('button:has-text("with email"), input[type=email]').first().click() // laptop: a button opens the form
  await page.fill('input[type=email]', `${who}.demo@haatmilao.test`)
  await page.fill('input[type=password]', env.DEMO_PASSWORD)
  await page.click('button[type=submit]')
  await page.waitForURL(`${base}/`)
  // skip the one-time permissions sheet
  await page.evaluate(() => {
    for (const k of Object.keys(localStorage)) {
      const id = k.startsWith('sb-') && JSON.parse(localStorage[k])?.user?.id
      if (id) localStorage.setItem('hm-permissions-asked:' + id, '1')
    }
  })
}

const tomorrow = new Date(Date.now() + 30 * 3600e3).toISOString().slice(0, 10)
const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
let tourUrl = ''
try {
  await signIn(page, 'mitu')
  await page.waitForTimeout(1200)
  await page.screenshot({ path: `${out}/home-390.png`, fullPage: true })
  await page.goto(`${base}/events/new?type=tour`)
  await page.waitForTimeout(800)
  await page.screenshot({ path: `${out}/list-390.png` })
  await page.fill('input[placeholder="Sajek weekend"]', 'E2E test tour')
  await page.getByRole('combobox', { name: 'Pick a place' }).selectOption({ index: 1 })
  const [y, m, d] = tomorrow.split('-')
  for (const which of ['First day', 'Last day'])
    for (const [box, v] of [['day', d], ['month', m], ['year', y]]) await page.getByLabel(`${which}: ${box}`).fill(v)
  await page.screenshot({ path: `${out}/new-390.png`, fullPage: true })
  await page.click('button:has-text("Create")')
  await page.waitForURL(/\/events\/[0-9a-f-]{36}$/)
  tourUrl = page.url()
  const panel = page.locator('.chat-panel')

  await page.goto(`${tourUrl}?tab=plan`)
  await panel.locator('input[placeholder="Bus leaves from Kalabagan"]').fill('Bus leaves from Kalabagan')
  await panel.locator('input[aria-label=Time]').fill('07:30')
  await panel.locator('button:has-text("Add")').click()
  await panel.locator('text=07:30').first().waitFor()
  await page.screenshot({ path: `${out}/plan-390.png`, fullPage: true })
  console.log('✔ plan item added')

  await page.goto(`${tourUrl}?tab=check`)
  await panel.locator('input[placeholder="Power bank"]').fill('Power bank')
  await panel.locator('button:has-text("Add")').click()
  await panel.locator('role=checkbox[name="Power bank"]').click()
  await page.waitForTimeout(800)
  await page.screenshot({ path: `${out}/check-390.png`, fullPage: true })
  console.log('✔ checklist item added and ticked')

  await page.goto(`${tourUrl}?tab=costs`)
  await panel.locator('input[placeholder="Bus tickets"]').fill('Bus tickets')
  await panel.locator('input[aria-label="Amount in taka"]').fill('1200')
  await panel.locator('button:has-text("Add")').click()
  await panel.locator('text=Who paid what').waitFor()
  await page.screenshot({ path: `${out}/costs-390.png`, fullPage: true })
  console.log('✔ cost added, split shown')

  const { client: mitu } = await demoUser(env, { email: 'mitu.demo@haatmilao.test', name: 'Mitu Rahman' })
  const { data: t } = await mitu.from('tours').select('invite_code').eq('id', tourUrl.split('/').pop()).single()
  const code = t.invite_code
  console.log(`✔ tour made, code ${code}`)

  // wide screen, same tour
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto(`${tourUrl}?tab=plan`)
  await page.waitForTimeout(1200)
  await page.screenshot({ path: `${out}/plan-1440.png` })
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)
  console.log(`✔ 1440 px, horizontal scroll: ${overflow}`)

  // Rafi opens the invite link: sees the preview, does not join
  const rafi = await browser.newPage({ viewport: { width: 390, height: 844 } })
  await signIn(rafi, 'rafi')
  await rafi.goto(`${base}/tours/join/${code}`) // an old invite link
  await rafi.waitForURL(`${base}/events/join/${code}`)
  await rafi.getByRole('button', { name: 'Join', exact: true }).waitFor()
  await rafi.screenshot({ path: `${out}/join-390.png` })
  const narrow = await rafi.evaluate(() => document.documentElement.scrollWidth > innerWidth)
  console.log(`✔ invite preview shown to Rafi, horizontal scroll: ${narrow}`)
  // and he can't open the tour itself without joining
  await rafi.goto(tourUrl)
  await rafi.waitForSelector('text=Event not found')
  console.log('✔ non-member sees "Event not found"')
  await rafi.close()
} finally {
  // clean up: Mitu deletes the test tour
  if (tourUrl) {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto(`${tourUrl}?tab=people`)
    await page.locator('.chat-panel button:has-text("Delete event")').click()
    await page.locator('.chat-panel button:has-text("Delete event")').click()
    await page.waitForURL(`${base}/events`)
    console.log('✔ test tour deleted')
  }
  await browser.close()
}
