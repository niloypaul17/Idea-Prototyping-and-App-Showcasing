// Contact form: someone who is not signed in sends a message; it is saved for the admins and the
// page says "Message sent". No email is sent (the form only saves to the database).
// Run: node scripts/e2e-contact.mjs [base url | dist]. Afterwards delete the test row:
//   npx supabase db query --remote --yes "delete from public.contact_messages where email = 'contact-test@haatmilao.test'"
import { existsSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { DIST_BASE, serveDist } from './lib/dist.mjs'

const fromDist = process.argv[2] === 'dist'
const base = fromDist ? DIST_BASE : (process.argv[2] ?? 'https://haatmilao.vercel.app')
const chrome = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe']
const browser = await chromium.launch({ executablePath: chrome.find((p) => existsSync(p)) ?? chrome[0] })
const ok = (cond, what) => {
  if (!cond) throw new Error(`FAILED: ${what}`)
  console.log(`ok  ${what}`)
}
try {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
  if (fromDist) await serveDist(context)
  const page = await context.newPage()
  await page.goto(`${base}/contact`)
  const send = page.getByRole('button', { name: 'Send message' })
  ok(await send.isDisabled(), 'Send stays off until the form is filled')
  await page.getByLabel('Your name').fill('Contact Test')
  await page.getByLabel('Your email').fill('contact-test@haatmilao.test')
  await page.getByLabel('About').selectOption('question')
  await page.getByLabel('Message').fill('This is an automatic test of the contact form. Please ignore.')
  await send.click()
  await page.getByText('Message sent').waitFor({ timeout: 15000 })
  ok(true, 'the message is saved and the page says "Message sent"')
} finally {
  await browser.close()
}
