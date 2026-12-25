// Private chat, checked with real browsers and the real database.
//   Mitu writes to Rafi (they shook hands): text, typing, seen, edit, reaction, file, voice note, game, search,
//   delete for me, unsend, a call that is declined and one that is answered.
//   The database holds only locked text; a third person sees nothing and can't write.
//   Rafi makes a recovery code; a fresh browser reads nothing with a wrong code and everything with the right one.
//   When the handshake is removed, nobody can write any more, but both can still read.
// The demo people's handshake is put back as it was. The chat itself stays (nobody can delete a private chat).
// Run: node scripts/e2e-private-chat.mjs [dist | base url]      Screenshots: $TEMP/private-chat-*.png
import { existsSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { loadEnv, demoUser } from './lib/env.mjs'
import { DIST_BASE, serveDist } from './lib/dist.mjs'

const fromDist = process.argv[2] === 'dist'
const base = fromDist ? DIST_BASE : (process.argv[2] ?? 'https://haatmilao.vercel.app')
const shots = process.env.TEMP ?? '.'
const env = loadEnv()
const who = {}
for (const [k, name] of [['mitu', 'Mitu Rahman'], ['rafi', 'Rafi'], ['tanvir', 'Tanvir']]) who[k] = await demoUser(env, { email: `${k}.demo@haatmilao.test`, name })
const { mitu, rafi, tanvir } = who
const ok = (cond, what) => {
  if (!cond) throw new Error(`FAILED: ${what}`)
  console.log(`ok  ${what}`)
}
const rpc = async (p, fn, args) => {
  const { data, error } = await p.client.rpc(fn, args)
  if (error) throw new Error(`${fn}: ${error.message}`)
  return data
}
const relation = async () => (await rpc(mitu, 'profile_view', { p_user: rafi.id }))[0]?.relation
const before = await relation()
async function connect() {
  if ((await relation()) === 'handshake') return
  await rpc(mitu, 'request_handshake', { p_target: rafi.id })
  if ((await relation()) !== 'handshake') await rpc(rafi, 'respond_handshake', { p_other: mitu.id, p_accept: true })
}

const chrome = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe']
const browser = await chromium.launch({ executablePath: chrome.find((p) => existsSync(p)) ?? chrome[0], args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] })
async function openAs(name, path) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block', permissions: ['camera', 'microphone', 'clipboard-read', 'clipboard-write'] })
  if (fromDist) await serveDist(context)
  await context.addInitScript((id) => {
    localStorage.setItem(`hm-permissions-asked:${id}`, '1')
    localStorage.setItem('hm-lang', 'en')
  }, who[name].id)
  const page = await context.newPage()
  page.on('pageerror', (e) => console.log(`  [${name} page error] ${e.stack?.split('\n').slice(0, 4).join(' | ')}`))
  await page.goto(`${base}/login`)
  await page.getByRole('button', { name: 'I understand' }).click({ timeout: 4000 }).catch(() => {})
  await page.locator('button:has-text("with email"), input[type=email]').first().click()
  await page.fill('input[type=email]', `${name}.demo@haatmilao.test`)
  await page.fill('input[type=password]', env.DEMO_PASSWORD)
  await page.click('button[type=submit]')
  await page.waitForURL(`${base}/`)
  if (path) await page.goto(base + path)
  return page
}
const box = (p) => p.getByRole('textbox', { name: 'Message' })
const ready = (p) => p.waitForFunction(() => document.querySelector('textarea[aria-label="Message"]')?.disabled === false, null, { timeout: 45000 })
const send = async (p, words) => {
  await box(p).fill(words)
  await p.getByRole('button', { name: 'Send', exact: true }).click()
}
const hold = (p, words) => p.locator('.chat-bubble', { hasText: words }).last().click({ button: 'right' })
const word = Math.random().toString(36).slice(2, 8)
const secret = `the blue umbrella ${word}`
let pages = []
try {
  await connect()

  // from the profile to the chat
  const pm = await openAs('mitu', `/u/${rafi.id}`)
  pages = [pm]
  await pm.getByRole('button', { name: 'Message', exact: true }).click()
  await pm.waitForURL(/\/messages\/[0-9a-f-]{36}$/)
  const id = pm.url().slice(-36)
  await ready(pm)
  ok(true, 'the Message button on a profile opens the private chat')
  await send(pm, secret)
  await pm.locator('.chat-bubble', { hasText: secret }).waitFor()

  const pr = await openAs('rafi')
  pages = [pm, pr]
  await pr.getByRole('link', { name: /Messages, \d+ new/ }).first().click()
  await pr.locator('.swipe', { hasText: 'Mitu' }).getByLabel(/unread/).waitFor()
  await pr.screenshot({ path: `${shots}/private-chat-list.png` })
  ok(true, 'Rafi sees the badge and the unread chat in the list')
  await pr.locator('.swipe a', { hasText: 'Mitu' }).click()
  await pr.locator('.chat-bubble', { hasText: secret }).waitFor({ timeout: 60000 })
  await ready(pr)
  ok(true, 'Rafi reads the message (key shared phone to phone)')
  await pm.locator('.chat-meta', { hasText: 'Seen' }).waitFor({ timeout: 20000 })
  ok(true, 'Mitu sees "Seen"')

  await box(pr).pressSequentially('I am', { delay: 60 })
  await pm.locator('.chat-typing').waitFor({ timeout: 10000 })
  ok(true, 'Mitu sees that Rafi is typing')
  await send(pr, `I am comming ${word}`)
  await pm.locator('.chat-bubble', { hasText: 'I am comming' }).waitFor({ timeout: 20000 })
  ok((await pm.locator('.chat-typing').count()) === 0, '"typing" goes away when the message arrives')

  await hold(pr, 'I am comming')
  await pr.waitForTimeout(500)
  await pr.screenshot({ path: `${shots}/private-chat-menu.png` })
  await pr.getByRole('button', { name: 'Edit', exact: true }).click()
  await box(pr).fill(`I am coming ${word}`)
  await pr.getByRole('button', { name: 'Send', exact: true }).click()
  await pm.locator('.chat-bubble', { hasText: 'I am coming' }).waitFor({ timeout: 20000 })
  await pm.locator('.chat-meta', { hasText: 'Edited' }).waitFor()
  ok(true, 'an edit reaches the other phone and says "Edited"')

  await hold(pm, 'I am coming')
  await pm.getByRole('button', { name: 'Love', exact: true }).click()
  await pr.locator('.chat-faces').last().waitFor({ timeout: 20000 })
  ok(true, 'a reaction arrives')

  await pm.locator('input[type=file][multiple]').last().setInputFiles([{ name: `list-${word}.txt`, mimeType: 'text/plain', buffer: Buffer.from('rice, eggs') }])
  await pr.getByText(`list-${word}.txt`).waitFor({ timeout: 40000 })
  ok(true, 'a file arrives')
  const mb = await pm.getByRole('button', { name: /^Record a voice note/ }).boundingBox()
  await pm.mouse.move(mb.x + mb.width / 2, mb.y + mb.height / 2)
  await pm.mouse.down()
  await pm.getByText(/Slide left to cancel/).waitFor({ timeout: 8000 })
  await pm.waitForTimeout(1500)
  await pm.mouse.up()
  await pr.locator('audio.chat-voice').last().waitFor({ timeout: 40000 })
  ok(true, 'a voice note arrives')

  // three in a row: Mitu wins with the top row
  await pm.getByRole('button', { name: /^More things|^More$|^More:/ }).or(pm.locator('.chat-composer button[aria-label^="More"]')).first().click()
  await pm.waitForTimeout(600)
  await pm.screenshot({ path: `${shots}/private-chat-tray.png` })
  await pm.getByRole('menuitem', { name: 'Play here' }).click()
  await pm.getByRole('button', { name: 'Three in a row' }).click()
  const g = (p) => p.locator('.chat-game').last()
  for (const [p, sq] of [[pm, 1], [pr, 4], [pm, 2], [pr, 5], [pm, 3]]) {
    await g(p).getByRole('button', { name: `Square ${sq}`, exact: true }).click({ timeout: 20000 })
    await g(p === pm ? pr : pm).getByRole('button', { name: new RegExp(`^Square ${sq}, `) }).waitFor({ timeout: 20000 })
  }
  await g(pr).getByText(/won/).waitFor()
  await g(pm).getByText('You won').waitFor()
  await pm.waitForTimeout(400)
  await pm.screenshot({ path: `${shots}/private-chat-game.png` })
  ok(true, 'a whole game of three in a row, move by move on both phones')

  await pm.goto(`${base}/messages/${id}?tab=search`)
  await pm.getByRole('textbox', { name: 'Search in this chat' }).fill('umbrella ' + word)
  await pm.locator('.chat-pin-item', { hasText: secret }).waitFor({ timeout: 20000 })
  ok(true, 'the search finds an old message')
  await pm.locator('.chat-pin-item').first().click()

  await send(pr, `oops ${word}`)
  await pm.locator('.chat-bubble', { hasText: `oops ${word}` }).waitFor({ timeout: 20000 })
  await hold(pm, `oops ${word}`)
  ok((await pm.getByRole('button', { name: 'Unsend for everyone' }).count()) === 0, "Mitu can't unsend Rafi's message")
  await pm.getByRole('button', { name: 'Delete for me' }).click()
  await pm.locator('.chat-bubble', { hasText: `oops ${word}` }).waitFor({ state: 'detached' })
  ok((await pr.locator('.chat-bubble', { hasText: `oops ${word}` }).count()) === 1, '"Delete for me" leaves it on the other phone')
  await send(pr, `wrong chat ${word}`)
  await pm.locator('.chat-bubble', { hasText: `wrong chat ${word}` }).waitFor({ timeout: 20000 })
  await hold(pr, `wrong chat ${word}`)
  await pr.getByRole('button', { name: 'Unsend for everyone' }).click()
  await pr.getByRole('button', { name: /^(Delete|Unsend)/ }).last().click({ timeout: 1500 }).catch(() => {})
  await pm.locator('.chat-bubble', { hasText: `wrong chat ${word}` }).waitFor({ state: 'detached', timeout: 20000 })
  ok(true, 'an unsent message disappears on both phones')

  // calls: Rafi is on another page
  await pr.goto(`${base}/games`)
  await pr.waitForTimeout(2500)
  await ready(pm)
  await pm.getByRole('button', { name: 'Voice call' }).click()
  await pr.getByRole('alertdialog').waitFor({ timeout: 20000 })
  await pr.screenshot({ path: `${shots}/private-chat-ringing.png` })
  await pr.getByRole('button', { name: 'Decline' }).click()
  await pm.locator('.call-screen').waitFor({ state: 'detached', timeout: 20000 })
  ok(true, 'a call rings on any page; Decline ends it for the caller too')
  await pm.waitForTimeout(1500)
  await pm.getByRole('button', { name: 'Video call' }).click()
  await pr.getByRole('button', { name: 'Answer' }).click({ timeout: 20000 })
  await pm.locator('.call-tile video:not(.sr-only)').waitFor({ timeout: 45000 })
  await pr.locator('.call-tile video:not(.sr-only)').waitFor({ timeout: 45000 })
  ok(true, 'Answer connects the video call')
  await pm.getByRole('button', { name: 'Leave the call' }).click()
  await pr.locator('.call-screen').waitFor({ state: 'detached', timeout: 30000 })

  // what the database and a third person can see
  const { data: rows } = await rafi.client.from('tour_messages').select('body, kind').eq('tour_id', id)
  ok(rows.length > 10 && rows.filter((r) => r.kind !== 'system').every((r) => /^e2e1:\d+:/.test(r.body)) && !JSON.stringify(rows).includes(word), `all ${rows.length} stored messages are locked, reactions and moves too`)
  for (const [t, col] of [['tours', 'id'], ['tour_messages', 'tour_id'], ['tour_members', 'tour_id'], ['tour_keys', 'tour_id']]) {
    const { data } = await tanvir.client.from(t).select('*').eq(col, id)
    ok(!data?.length, `a third person sees nothing in ${t}`)
  }
  ok(Boolean((await tanvir.client.rpc('send_tour_message', { p_tour: id, p_kind: 'text', p_body: rows[0].body })).error), "a third person can't write")
  ok(!(await tanvir.client.storage.from('tour-files').list(id)).data?.length, "a third person can't list the files")

  // recovery code. Mitu's phone is closed first: it would hand the keys to Rafi's new phone by itself
  await pr.goto(`${base}/settings/messages`)
  const make = pr.getByRole('button', { name: /^Make (my|a new) code$/ })
  await make.click({ timeout: 20000 })
  await make.click({ timeout: 2000 }).catch(() => {}) // an older code: asked once more
  await pr.locator('.chat-code').waitFor({ timeout: 40000 })
  await pr.waitForTimeout(1000)
  const code = (await pr.locator('.chat-code .sr-only').textContent()).trim()
  await pr.screenshot({ path: `${shots}/private-chat-code.png` })
  ok(/^([0-9A-Z]{4}-){5}[0-9A-Z]{4}$/.test(code), 'Rafi gets a recovery code')
  await pm.context().close()
  await pr.context().close()
  const pn = await openAs('rafi', '/messages')
  pages = [pn]
  const field = pn.getByLabel('Recovery code')
  await field.waitFor({ timeout: 20000 })
  await field.fill('0000-1111-2222-3333-4444-5555')
  await pn.getByRole('button', { name: 'Open my messages' }).click()
  await pn.getByText(/does not open your chats/).waitFor({ timeout: 20000 })
  ok(true, 'a wrong code opens nothing')
  await field.fill(code.toLowerCase().replaceAll('-', ' '))
  await pn.getByRole('button', { name: 'Open my messages' }).click()
  await pn.getByText('Your older messages are open on this phone now.').waitFor({ timeout: 30000 })
  await pn.goto(`${base}/messages/${id}?tab=search`)
  await pn.getByRole('textbox', { name: 'Search in this chat' }).fill('umbrella ' + word)
  await pn.locator('.chat-pin-item', { hasText: secret }).waitFor({ timeout: 30000 })
  ok(true, 'the right code opens the whole history on a new phone')

  // the handshake ends: reading stays, writing stops
  await rpc(mitu, 'remove_handshake', { p_other: rafi.id })
  ok(Boolean((await mitu.client.rpc('send_tour_message', { p_tour: id, p_kind: 'text', p_body: rows.find((r) => r.kind === 'text').body })).error), 'without the handshake the database refuses a message')
  await pn.goto(`${base}/messages/${id}`)
  await pn.getByText(/You can read this chat, but not write/).waitFor({ timeout: 20000 })
  await pn.locator('.chat-bubble').first().waitFor()
  await pn.screenshot({ path: `${shots}/private-chat-readonly.png` })
  ok(true, 'the chat says it is read-only; the messages are still there')
  console.log('\nAll private chat checks passed.')
} catch (e) {
  for (const [i, p] of pages.entries()) await p.screenshot({ path: `${shots}/private-chat-fail-${i}.png` }).catch(() => {})
  throw e
} finally {
  if (before === 'handshake') await connect().catch((e) => console.log('could not put the handshake back:', e.message))
  else await mitu.client.rpc('remove_handshake', { p_other: rafi.id })
  await browser.close()
}
