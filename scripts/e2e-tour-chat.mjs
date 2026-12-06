// End-to-end encryption of tour chats, checked on the live site with two real browsers.
//   Mitu and Rafi each open the tour chat in their own browser (each makes its own device key).
//   Mitu writes; Rafi's browser shows the words. The database holds only "e2e1:..." locked text.
//   Mitu sends a photo; the stored file is locked bytes (not a PNG), Rafi's browser shows it.
//   Rafi leaves; Mitu's phone makes a new key (version 2) that Rafi's device never gets.
// A temporary tour is made and deleted at the end (with its files).
// Run: node scripts/e2e-tour-chat.mjs [base url, default https://haatmilao.vercel.app]
import { existsSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { loadEnv, demoUser } from './lib/env.mjs'

const base = process.argv[2] ?? 'https://haatmilao.vercel.app'
const env = loadEnv()
const { client: mitu, id: mituId } = await demoUser(env, { email: 'mitu.demo@haatmilao.test', name: 'Mitu Rahman' })
const { client: rafi, id: rafiId } = await demoUser(env, { email: 'rafi.demo@haatmilao.test', name: 'Rafi' })
const ok = (cond, what) => {
  if (!cond) throw new Error(`FAILED: ${what}`)
  console.log(`ok  ${what}`)
}

const today = new Date(Date.now() + 6 * 3600e3).toISOString().slice(0, 10)
const later = new Date(Date.now() + 3 * 86400e3).toISOString().slice(0, 10)
const { data: tourId, error: tErr } = await mitu.rpc('create_tour', {
  p_title: 'E2EE test trip', p_destination: 'Sylhet', p_start: today, p_end: later,
  p_meet_label: null, p_meet_lat: null, p_meet_lng: null, p_meet_at: null,
})
if (tErr) throw tErr
const { data: t } = await mitu.from('tours').select('invite_code').eq('id', tourId).single()
const { error: jErr } = await rafi.rpc('join_tour', { p_code: t.invite_code })
if (jErr) throw jErr

const chrome = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe']
const browser = await chromium.launch({ executablePath: chrome.find((p) => existsSync(p)) ?? chrome[0] })

async function openAs(who) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
  const page = await context.newPage()
  page.on('pageerror', (e) => console.log(`  [${who} page error] ${e.stack?.split('\n').slice(0, 4).join(' | ')}`))
  await page.goto(`${base}/login`)
  await page.getByRole('button', { name: 'I understand' }).click({ timeout: 4000 }).catch(() => {})
  await page.getByRole('button', { name: /with email/ }).click()
  await page.fill('input[type=email]', `${who}.demo@haatmilao.test`)
  await page.fill('input[type=password]', env.DEMO_PASSWORD)
  await page.click('button[type=submit]')
  await page.waitForURL(`${base}/`)
  await page.goto(`${base}/tours/${tourId}`)
  return page
}

const secret = `meet at the tea stall ${Math.random().toString(36).slice(2, 8)}`
try {
  const pm = await openAs('mitu')
  const pr = await openAs('rafi')
  const box = (p) => p.getByRole('textbox', { name: 'Message' })
  await box(pm).waitFor()
  await pm.waitForFunction(() => !document.querySelector('textarea[aria-label="Message"]')?.disabled, null, { timeout: 30000 })
  ok(true, 'Mitu\'s chat unlocked (device key made, chat key version 1)')

  await box(pm).fill(`@rafi ${secret}`)
  await box(pm).press('Enter')
  await pm.getByText(secret).waitFor({ timeout: 15000 })
  ok(true, 'Mitu sees her own message')

  const { data: rows } = await rafi.from('tour_messages').select('body, kind').eq('tour_id', tourId)
  ok(rows.length === 1 && /^e2e1:[0-9]+:/.test(rows[0].body) && !rows[0].body.includes('tea stall'),
    `the database holds only locked text, not the words (found: ${JSON.stringify(rows).slice(0, 160)})`)
  const { data: note } = await rafi.from('notifications').select('body').eq('user_id', rafiId)
    .like('link', `%${tourId}%`).order('created_at', { ascending: false }).limit(1)
  ok(note?.[0]?.body === 'New message', 'Rafi\'s mention notification does not carry the words')

  // Rafi's device gets the key from Mitu's phone (shared every few seconds while her chat is open)
  await pr.getByText(secret).waitFor({ timeout: 60000 })
  ok(true, 'Rafi\'s browser opened the message (key shared device to device)')

  await box(pr).fill('On my way')
  await box(pr).press('Enter')
  await pm.getByText('On my way').waitFor({ timeout: 20000 })
  ok(true, 'Mitu sees Rafi\'s reply live')

  // a photo: a tiny PNG made in the page
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')
  await pm.locator('input[type=file][accept="image/jpeg,image/png,image/webp,image/gif"]').setInputFiles({ name: 'ticket.png', mimeType: 'image/png', buffer: png })
  await pr.locator('img.tour-photo').waitFor({ timeout: 60000 })
  const src = await pr.locator('img.tour-photo').getAttribute('src')
  ok(src?.startsWith('blob:'), 'Rafi\'s browser shows the photo (opened on the device)')
  const { data: files } = await rafi.from('tour_messages').select('file_path, mime').eq('tour_id', tourId).eq('kind', 'image')
  const { data: blob } = await rafi.storage.from('tour-files').download(files[0].file_path)
  const head = Buffer.from(await blob.arrayBuffer()).subarray(0, 8)
  ok(!head.equals(png.subarray(0, 8)) && files[0].file_path.endsWith('.bin'), 'the stored photo is locked bytes, not a PNG')

  // Rafi leaves: Mitu's phone makes key version 2, which Rafi's device never receives
  await rafi.from('tour_members').delete().eq('tour_id', tourId).eq('user_id', rafiId)
  await pm.reload()
  await box(pm).waitFor()
  await pm.waitForFunction(() => !document.querySelector('textarea[aria-label="Message"]')?.disabled, null, { timeout: 30000 })
  await box(pm).fill('after Rafi left')
  await box(pm).press('Enter')
  await pm.getByText('after Rafi left').waitFor({ timeout: 15000 })
  const { data: last } = await mitu.from('tour_messages').select('body').eq('tour_id', tourId)
    .order('created_at', { ascending: false }).limit(1)
  ok(last[0].body.startsWith('e2e1:2:'), 'a new key (version 2) is used after someone left')
  const { data: rafiKeys } = await rafi.from('tour_keys').select('version').eq('tour_id', tourId)
  ok(!rafiKeys.some((k) => k.version === 2), 'Rafi\'s device has no copy of the new key')

  await pm.screenshot({ path: `${process.env.TEMP ?? '.'}/tour-chat-mitu.png` })
  console.log('\nAll end-to-end encryption checks passed.')
} finally {
  const { data: list } = await mitu.storage.from('tour-files').list(tourId)
  if (list?.length) await mitu.storage.from('tour-files').remove(list.map((f) => `${tourId}/${f.name}`))
  await mitu.from('tours').delete().eq('id', tourId)
  await browser.close()
  void mituId
}
