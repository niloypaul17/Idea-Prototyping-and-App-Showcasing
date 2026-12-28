// End-to-end encryption of tour chats, checked on the live site with two real browsers.
//   Mitu and Rafi each open the tour chat in their own browser (each makes its own device key).
//   Mitu writes; Rafi's browser shows the words. The database holds only "e2e1:..." locked text.
//   Mitu sends a photo; the stored file is locked bytes (not a PNG), Rafi's browser shows it.
//   Messenger layout: reply and pin from the hold menu, the "+" tray, the one-tap emoji, the theme,
//   and a video call between the two browsers (fake cameras) that connects phone to phone.
//   Rafi leaves; Mitu's phone makes a new key version that Rafi's device never gets.
// A temporary tour is made and deleted at the end (with its files).
// Run: node scripts/e2e-tour-chat.mjs [base url, default https://haatmilao.vercel.app | dist]
//   "dist" checks the build in dist/ before it is deployed (no server needed, scripts/lib/dist.mjs).
// Screenshots go to $TEMP/tour-chat-*.png
import { existsSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { loadEnv, demoUser } from './lib/env.mjs'
import { DIST_BASE, serveDist } from './lib/dist.mjs'

const fromDist = process.argv[2] === 'dist'
const base = fromDist ? DIST_BASE : (process.argv[2] ?? 'https://haatmilao.vercel.app')
const shots = process.env.TEMP ?? '.'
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
// fake camera and microphone for the call check
const browser = await chromium.launch({
  executablePath: chrome.find((p) => existsSync(p)) ?? chrome[0],
  args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--auto-select-desktop-capture-source=Entire screen'],
})

async function openAs(who) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block',
    permissions: ['camera', 'microphone'],
  })
  if (fromDist) await serveDist(context)
  const page = await context.newPage()
  page.on('pageerror', (e) => console.log(`  [${who} page error] ${e.stack?.split('\n').slice(0, 4).join(' | ')}`))
  await page.goto(`${base}/login`)
  await page.getByRole('button', { name: 'I understand' }).click({ timeout: 4000 }).catch(() => {})
  await page.locator('button:has-text("with email"), input[type=email]').first().click() // laptop: a button opens the form
  await page.fill('input[type=email]', `${who}.demo@haatmilao.test`)
  await page.fill('input[type=password]', env.DEMO_PASSWORD)
  await page.click('button[type=submit]')
  await page.waitForURL(`${base}/`)
  // skip the one-time permissions sheet
  await page.evaluate((id) => localStorage.setItem(`hm-permissions-asked:${id}`, '1'), who === 'mitu' ? mituId : rafiId)
  await page.goto(`${base}/tours/${tourId}`) // the old address: must land on /events
  await page.waitForURL(`${base}/events/${tourId}`)
  return page
}

const send = async (p, words) => {
  await p.getByRole('textbox', { name: 'Message' }).fill(words)
  await p.getByRole('button', { name: 'Send', exact: true }).click()
}
let pages = []
const secret = `meet at the tea stall ${Math.random().toString(36).slice(2, 8)}`
try {
  const pm = await openAs('mitu')
  const pr = await openAs('rafi')
  pages = [pm, pr]
  const box = (p) => p.getByRole('textbox', { name: 'Message' })
  await box(pm).waitFor()
  await pm.waitForFunction(() => !document.querySelector('textarea[aria-label="Message"]')?.disabled, null, { timeout: 30000 })
  ok(true, 'Mitu\'s chat unlocked (device key made, chat key version 1)')

  ok(await pm.locator('.app-bottom-nav').count() === 0, 'the app bar is hidden while the chat is open')
  await send(pm, `@rafi ${secret}`)
  await pm.getByText(secret).waitFor({ timeout: 15000 })
  ok(true, 'Mitu sees her own message')

  let rows = []
  for (let i = 0; i < 10 && !rows.length; i++) {
    ;({ data: rows } = await rafi.from('tour_messages').select('body, kind').eq('tour_id', tourId))
    if (!rows?.length) await new Promise((r) => setTimeout(r, 500))
  }
  ok(rows.length === 1 && /^e2e1:[0-9]+:/.test(rows[0].body) && !rows[0].body.includes('tea stall'),
    `the database holds only locked text, not the words (found: ${JSON.stringify(rows).slice(0, 160)})`)
  const { data: note } = await rafi.from('notifications').select('body').eq('user_id', rafiId)
    .like('link', `%${tourId}%`).order('created_at', { ascending: false }).limit(1)
  ok(note?.[0]?.body === 'New message', 'Rafi\'s mention notification does not carry the words')

  // Rafi's device gets the key from Mitu's phone (shared every few seconds while her chat is open)
  await pr.getByText(secret).waitFor({ timeout: 60000 })
  ok(true, 'Rafi\'s browser opened the message (key shared device to device)')

  await send(pr, 'On my way')
  await pm.getByText('On my way').waitFor({ timeout: 20000 })
  ok(true, 'Mitu sees Rafi\'s reply live')

  // hold menu (right-click works the same as holding): reply, then pin
  await pm.getByText('On my way').click({ button: 'right' })
  await pm.getByRole('button', { name: 'Reply' }).click()
  await send(pm, 'Great, see you')
  await pr.locator('.chat-quote', { hasText: 'On my way' }).waitFor({ timeout: 20000 })
  ok(true, 'a reply shows the quoted message on Rafi\'s phone (quote travels encrypted)')
  await pr.getByText('Great, see you').click({ button: 'right' })
  await pr.getByRole('button', { name: 'Pin for everyone' }).click()
  await pm.locator('.chat-pinbar', { hasText: 'Great, see you' }).waitFor({ timeout: 20000 })
  ok(true, 'Rafi pinned a message; Mitu sees it in the pinned bar')

  // a poll reaches the other phone, and so does a vote on it
  await pm.getByRole('button', { name: /^More:/ }).click()
  await pm.getByRole('menuitem', { name: 'Poll' }).click()
  await pm.getByPlaceholder('Ask the group something').fill('Which day?')
  await pm.getByPlaceholder('Option 1').fill('Friday')
  await pm.getByPlaceholder('Option 2').fill('Saturday')
  await pm.getByRole('button', { name: 'Send poll' }).click()
  await pr.getByRole('button', { name: /Friday/ }).click({ timeout: 20000 })
  await pm.getByText(/Votes: 1/).waitFor({ timeout: 20000 })
  ok(true, 'a poll arrives and Rafi\'s vote is counted on Mitu\'s phone')

  // two files at once
  await pm.locator('input[type=file][multiple]').last().setInputFiles([
    { name: 'notes-1.txt', mimeType: 'text/plain', buffer: Buffer.from('one') },
    { name: 'notes-2.txt', mimeType: 'text/plain', buffer: Buffer.from('two') },
  ])
  await pr.getByText('notes-1.txt').waitFor({ timeout: 30000 })
  await pr.getByText('notes-2.txt').waitFor({ timeout: 30000 })
  ok(true, 'two files chosen together both arrive')

  // the "+" tray, the one-tap emoji, the theme
  await pm.getByRole('button', { name: /^More:/ }).click()
  await pm.getByRole('menuitem', { name: 'Costs' }).waitFor()
  await pm.waitForTimeout(700) // the tiles pop in one after another
  await pm.screenshot({ path: `${shots}/tour-chat-tray.png` })
  ok(true, 'the + tray opens with its tiles')
  await pm.getByRole('button', { name: /^Close more/ }).click()
  await pm.getByRole('button', { name: 'Send 👍' }).click()
  await pr.locator('.chat-bubble.is-emoji').waitFor({ timeout: 20000 })
  ok(true, 'the one-tap emoji arrives big, without a bubble')
  // hold-to-record voice note: press and hold the mic (fake microphone), let go to send; Rafi gets a player
  const mic = pm.getByRole('button', { name: /^Record a voice note/ })
  const mb = await mic.boundingBox()
  await pm.mouse.move(mb.x + mb.width / 2, mb.y + mb.height / 2)
  await pm.mouse.down()
  await pm.getByText(/Slide left to cancel/).waitFor({ timeout: 8000 })
  ok(true, 'holding the mic starts recording and shows "slide left to cancel"')
  await pm.waitForTimeout(2200)
  await pm.mouse.up()
  await pr.locator('audio.chat-voice').waitFor({ timeout: 40000 })
  ok(true, 'letting go sent the voice note; Rafi\'s phone shows the player (locked file, opened on his phone)')
  await send(pm, 'voice check done')
  // a quick tap (under 0.6 s) must not send a note
  const before = await pm.locator('audio.chat-voice').count()
  await pm.mouse.move(mb.x + mb.width / 2, mb.y + mb.height / 2)
  await pm.mouse.down(); await pm.waitForTimeout(150); await pm.mouse.up()
  await pm.waitForTimeout(1500)
  ok((await pm.locator('audio.chat-voice').count()) === before, 'a quick tap does not send a voice note')
  await pm.goto(`${base}/events/${tourId}?tab=look`)
  await pm.getByRole('radio', { name: 'Dusk' }).click()
  await pm.getByRole('button', { name: 'Back to event settings' }).click()
  await pm.screenshot({ path: `${shots}/tour-chat-settings.png` })
  await pm.getByRole('button', { name: 'Back to the chat' }).click()
  await pr.waitForFunction(() => getComputedStyle(document.querySelector('.chat-thread')).backgroundImage.includes('gradient'), null, { timeout: 20000 })
  ok(true, 'Mitu changed the theme; Rafi\'s chat changed live')
  await pm.screenshot({ path: `${shots}/tour-chat-thread.png` })

  // the map: destination, two numbered stops and the route card
  for (const [fn, args] of [
    ['set_tour_destination', { p_name: 'Ratargul Swamp Forest', p_lat: 25.0007, p_lng: 91.9667 }],
    ['add_tour_checkpoint', { p_name: 'Sylhet Rail Station', p_lat: 24.8866, p_lng: 91.8687 }],
    ['add_tour_checkpoint', { p_name: 'Gowainghat', p_lat: 25.1043, p_lng: 91.9983 }],
  ]) {
    const { error } = await mitu.rpc(fn, { p_tour: tourId, ...args })
    if (error) throw error
  }
  await pm.goto(`${base}/events/${tourId}?tab=map`)
  await pm.locator('.map-stop').nth(1).waitFor({ timeout: 20000 })
  ok((await pm.locator('.map-stop').count()) === 2 && (await pm.locator('.map-dest').count()) === 1, 'the map shows the destination and the numbered stops')
  await pm.waitForTimeout(1500) // tiles
  await pm.screenshot({ path: `${shots}/tour-chat-map.png` })
  await pm.goto(`${base}/events/${tourId}`)

  // tablet and laptop: the chat fills the screen, settings dock on the right (wide screens)
  for (const [w, h] of [[820, 1180], [1440, 900]]) {
    await pm.setViewportSize({ width: w, height: h })
    await pm.goto(`${base}/events/${tourId}?tab=settings`)
    await pm.getByRole('button', { name: 'Back to the chat' }).waitFor()
    await pm.waitForTimeout(2500)
    await pm.screenshot({ path: `${shots}/tour-chat-${w}.png` })
  }
  await pm.setViewportSize({ width: 390, height: 844 })
  await pm.goto(`${base}/events/${tourId}`)

  // a video call, phone to phone
  await box(pm).waitFor()
  await pm.waitForFunction(() => !document.querySelector('textarea[aria-label="Message"]')?.disabled, null, { timeout: 30000 })
  await pm.getByRole('button', { name: 'Video call' }).click()
  await pm.locator('.call-screen').waitFor()
  await pr.getByRole('button', { name: 'Join' }).last().click({ timeout: 30000 })
  await pm.locator('.call-tile video:not(.sr-only)').waitFor({ timeout: 45000 })
  await pr.locator('.call-tile video:not(.sr-only)').waitFor({ timeout: 45000 })
  await pm.waitForFunction(() => !document.querySelector('.call-name')?.textContent?.includes('connecting'), null, { timeout: 45000 })
  await pm.screenshot({ path: `${shots}/tour-chat-call.png` })
  ok(true, 'video call connected both ways (encrypted setup over the tour key)')
  // sharing the screen puts another picture in the same call, and stops again
  await pm.getByRole('button', { name: 'Share my screen' }).click()
  await pm.getByRole('button', { name: 'Stop sharing my screen' }).click({ timeout: 10000 })
  await pm.getByRole('button', { name: 'Share my screen' }).waitFor({ timeout: 10000 })
  ok(true, 'the screen can be shared in the call and stopped again')
  await pm.getByRole('button', { name: 'Leave the call' }).click()
  // Rafi is now alone: his call ends by itself after a few seconds, and the call is closed for everyone
  await pr.getByText('Everyone left, so the call ended.').waitFor({ timeout: 20000 })
  ok(true, 'the call ended by itself when nobody else was left in it')
  const { data: calls } = await mitu.from('tour_messages').select('call_ended_at, call_seconds').eq('tour_id', tourId).eq('tag', 'call')
  ok(calls.length === 1 && calls[0].call_ended_at && calls[0].call_seconds > 0, `the call message records its length (${calls[0]?.call_seconds} s)`)
  await pm.locator('.chat-call-note', { hasText: /Video call · \d/ }).waitFor({ timeout: 20000 })
  ok((await pm.locator('.chat-call-note button', { hasText: 'Join' }).count()) === 0 &&
     (await pr.locator('.chat-call-note button', { hasText: 'Join' }).count()) === 0, 'both chats show "Video call · length" and no Join button')

  // a photo: a tiny PNG made in the page
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')
  await pm.locator('input[type=file][accept="image/jpeg,image/png,image/webp,image/gif"]').setInputFiles({ name: 'ticket.png', mimeType: 'image/png', buffer: png })
  await pr.locator('img.chat-photo').waitFor({ timeout: 60000 })
  const src = await pr.locator('img.chat-photo').getAttribute('src')
  ok(src?.startsWith('blob:'), 'Rafi\'s browser shows the photo (opened on the device)')
  // holding a photo (finger: pointerdown, wait 600 ms) opens the menu with Delete, and does not open the photo
  await pr.locator('.chat-bubble.is-media').first().dispatchEvent('pointerdown', { pointerType: 'touch', clientX: 100, clientY: 400, bubbles: true })
  await pr.waitForTimeout(650)
  await pr.getByRole('dialog').getByRole('button', { name: /Save|Reply/ }).first().waitFor({ timeout: 5000 })
  await pr.locator('body').dispatchEvent('pointerup', { pointerType: 'touch', bubbles: true }) // lift the finger: until then the app swallows the next tap
  await pr.waitForTimeout(400)
  ok(true, 'holding a photo opens the message menu')
  await pr.keyboard.press('Escape')

  const { data: files } = await rafi.from('tour_messages').select('file_path, mime').eq('tour_id', tourId).eq('kind', 'image')
  const { data: blob } = await rafi.storage.from('tour-files').download(files[0].file_path)
  const head = Buffer.from(await blob.arrayBuffer()).subarray(0, 8)
  ok(!head.equals(png.subarray(0, 8)) && files[0].file_path.endsWith('.bin'), 'the stored photo is locked bytes, not a PNG')

  // a ticket: Mitu sends a PDF marked as a ticket; Rafi opens it full screen and downloads it
  await pm.getByRole('button', { name: /^More:/ }).click()
  const [chooser] = await Promise.all([pm.waitForEvent('filechooser'), pm.getByRole('menuitem', { name: 'Send a ticket' }).click()])
  await chooser.setFiles({ name: 'bus-ticket.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 test ticket %%EOF') })
  await pr.locator('.chat-bubble', { hasText: 'bus-ticket.pdf' }).locator('.chat-tag').waitFor({ timeout: 60000 })
  ok(true, 'the ticket arrives marked "Ticket"')
  await pr.locator('.chat-file', { hasText: 'bus-ticket.pdf' }).click()
  await pr.getByRole('dialog', { name: 'Ticket' }).waitFor({ timeout: 20000 })
  await pr.screenshot({ path: `${shots}/tour-chat-ticket.png` })
  const [dl] = await Promise.all([pr.waitForEvent('download'), pr.getByRole('button', { name: 'Download' }).click()])
  ok(dl.suggestedFilename() === 'bus-ticket.pdf', 'Rafi sees the ticket full screen and downloads it (bus-ticket.pdf)')
  await pr.getByRole('dialog').getByRole('button', { name: 'Close' }).click()
  await pr.getByRole('button', { name: /^More:/ }).click()
  await pr.getByRole('menuitem', { name: 'My tickets' }).click()
  await pr.getByRole('button', { name: 'Tickets', pressed: true }).waitFor({ timeout: 20000 })
  await pr.locator('.tour-file-tile', { hasText: 'Ticket' }).first().click()
  await pr.getByRole('dialog', { name: 'Ticket' }).waitFor({ timeout: 20000 })
  ok(true, '"My tickets" lists the tickets; one tap opens it again')
  await pr.getByRole('dialog').getByRole('button', { name: 'Close' }).click()

  // a photo behind the chat, only on Mitu's phone
  await pm.goto(`${base}/events/${tourId}?tab=look`)
  await pm.waitForFunction(() => !document.body.innerText.includes('Chat is locking'), null, { timeout: 5000 }).catch(() => {})
  await pm.waitForTimeout(12000) // the chat key must be open before a photo can be locked
  const [pick] = await Promise.all([pm.waitForEvent('filechooser'), pm.getByRole('button', { name: 'Choose a photo' }).click()])
  await pick.setFiles({ name: 'wall.png', mimeType: 'image/png', buffer: png })
  await pm.getByRole('button', { name: 'Change photo' }).waitFor({ timeout: 20000 }).catch(async (e) => {
    console.log('  [photo page text]', (await pm.locator('section', { hasText: 'Chat photo' }).innerText()).replace(/\s+/g, ' '))
    throw e
  })
  await pm.goto(`${base}/events/${tourId}`)
  await pm.waitForFunction(() => { const t = document.querySelector('.chat-thread'); return !!t && getComputedStyle(t).backgroundImage.includes('blob:') }, null, { timeout: 20000 })
  await pm.screenshot({ path: `${shots}/tour-chat-wallpaper.png` })
  const { data: wallFiles } = await mitu.storage.from('tour-files').list(tourId, { limit: 100 })
  const wf = wallFiles?.find((f) => /\.w\d+$/.test(f.name))
  ok(Boolean(wf), 'the chat photo is saved as a locked file (.w<key version>) for the whole tour')
  const { data: wb } = await mitu.storage.from('tour-files').download(`${tourId}/${wf.name}`)
  const wHead = new Uint8Array(await wb.arrayBuffer()).slice(0, 3)
  ok(!(wHead[0] === 0xff && wHead[1] === 0xd8), 'the stored chat photo is locked bytes, not a JPEG')

  // the group's round picture: Mitu picks it in the chat settings, Rafi's header shows the same picture, stored locked
  await pm.goto(`${base}/events/${tourId}?tab=settings`)
  await pm.waitForTimeout(8000)
  const [gpick] = await Promise.all([pm.waitForEvent('filechooser'), pm.getByRole('button', { name: 'Choose a group picture' }).click()])
  await gpick.setFiles({ name: 'group.png', mimeType: 'image/png', buffer: png })
  await pm.getByRole('button', { name: 'Change the group picture' }).waitFor({ timeout: 30000 })
  await pr.goto(`${base}/events/${tourId}`)
  await pr.waitForFunction(() => (b => !!b && getComputedStyle(b).backgroundImage.includes('blob:'))(document.querySelector('.chat-head .chat-badge')), null, { timeout: 40000 })
  ok(true, 'the group picture shows in the chat header on Rafi\'s phone too')
  const { data: gFiles } = await mitu.storage.from('tour-files').list(tourId, { limit: 100 })
  const gf = gFiles?.find((f) => /\.g\d+$/.test(f.name))
  const gHead = gf ? new Uint8Array(await (await mitu.storage.from('tour-files').download(`${tourId}/${gf.name}`)).data.arrayBuffer()).slice(0, 3) : [0xff, 0xd8]
  ok(Boolean(gf) && !(gHead[0] === 0xff && gHead[1] === 0xd8), 'the stored group picture is locked bytes (.g<key version>), not a JPEG')
  await pm.goto(`${base}/events/${tourId}`) // back to the chat (the settings panel was covering it)

  // Rafi leaves: Mitu's phone makes the next key version, which Rafi's device never receives
  // (a phone that waits over 3 s for a key makes a fresh one, so the version may already be above 1: compare with the one before)
  const vBefore = (await mitu.from('tours').select('key_version').eq('id', tourId).single()).data.key_version
  await rafi.from('tour_members').delete().eq('tour_id', tourId).eq('user_id', rafiId)
  await pm.reload()
  await box(pm).waitFor()
  await pm.waitForFunction(() => !document.querySelector('textarea[aria-label="Message"]')?.disabled, null, { timeout: 30000 })
  await send(pm, 'after Rafi left')
  await pm.getByText('after Rafi left').waitFor({ timeout: 15000 })
  // the bubble shows while the message is still being saved, so read until the save has landed
  let last = []
  for (let i = 0; i < 20; i++) {
    ;({ data: last } = await mitu.from('tour_messages').select('body').eq('tour_id', tourId).eq('kind', 'text')
      .order('created_at', { ascending: false }).limit(1))
    if (Number(/^e2e1:(\d+):/.exec(last[0]?.body ?? '')?.[1]) > vBefore) break
    await new Promise((r) => setTimeout(r, 500))
  }
  ok(Number(/^e2e1:(\d+):/.exec(last[0].body)?.[1]) > vBefore, `a new key (above version ${vBefore}) is used after someone left`)
  const { data: rafiKeys } = await rafi.from('tour_keys').select('version').eq('tour_id', tourId)
  ok(!rafiKeys.some((k) => k.version > vBefore), 'Rafi\'s device has no copy of the new key')

  await pm.screenshot({ path: `${shots}/tour-chat-mitu.png` })
  console.log('\nAll end-to-end encryption checks passed.')
} catch (e) {
  // what the screens showed when it failed
  await pages[0]?.screenshot({ path: `${shots}/tour-chat-fail-mitu.png` }).catch(() => {})
  await pages[1]?.screenshot({ path: `${shots}/tour-chat-fail-rafi.png` }).catch(() => {})
  throw e
} finally {
  const { data: list } = await mitu.storage.from('tour-files').list(tourId)
  if (list?.length) await mitu.storage.from('tour-files').remove(list.map((f) => `${tourId}/${f.name}`))
  await mitu.from('tours').delete().eq('id', tourId)
  await browser.close()
  void mituId
}
