// Browser check of the Events page: node scripts/e2e-event-menu.mjs [dist|url] [folder for pictures]
// Mitu makes a tour, a party and a study project (deleted at the end), then: the invite code is above the list;
// "…", right-click and holding a card open the menu; pin wins over the dragged order; mute, mark as read, copy code;
// leaving asks first; cancel and delete; a party and a study project never speak of tickets or hotels; a member
// who is not the admin gets no Cancel or Delete.
import assert from 'node:assert/strict'
import { launch, signedIn, openContext } from './lib/look.mjs'

const [target = 'dist', out] = process.argv.slice(2)
const [mitu, rafi] = await Promise.all([signedIn(), signedIn('rafi.demo@haatmilao.test')])
const browser = await launch()
const ids = []
const day = (n) => new Date(Date.now() + n * 86400e3).toISOString().slice(0, 10)
const make = async (type, title, start) => {
  const { data, error } = await mitu.db.rpc('create_event', { p_type: type, p_title: title, p_destination: null, p_start: start, p_end: start, p_lat: null, p_lng: null, p_meet_at: null, p_budget: null })
  if (error) throw error
  ids.push(data)
  return data
}
const ok = (what) => console.log('✔', what)
try {
  const { data: tour, error } = await mitu.db.rpc('create_tour', { p_title: 'Menu test tour', p_destination: 'Sylhet', p_start: day(20), p_end: day(21), p_meet_label: null, p_meet_lat: null, p_meet_lng: null, p_meet_at: null })
  if (error) throw error
  ids.push(tour)
  const party = await make('party', 'Menu test party', day(22))
  const study = await make('study', 'Menu test study', day(23))
  const { data: row } = await mitu.db.from('tours').select('invite_code').eq('id', party).single()
  const joined = await rafi.db.rpc('join_tour', { p_code: row.invite_code })
  if (joined.error) throw joined.error

  // ---------- computer ----------
  const pc = await openContext(browser, { target, user: mitu, width: 1280 })
  const page = await pc.ctx.newPage()
  const card = (name, p = page) => p.locator('.event-card', { hasText: name })
  const menu = (p = page) => p.getByRole('dialog')
  const pick = async (name, p = page) => { await menu(p).getByRole('button', { name, exact: true }).click(); await menu(p).waitFor({ state: 'detached' }) }
  await page.goto(pc.base + '/events')
  await card('Menu test study').waitFor()
  const top = (l) => l.evaluate((e) => e.getBoundingClientRect().top + scrollY)
  assert.ok(await top(page.getByText('Have an invite code?')) < await top(page.locator('.event-card').first()))
  ok('invite code and "Going somewhere?" are above the events')

  await card('Menu test study').getByRole('button', { name: 'More for Menu test study' }).click()
  await menu().waitFor()
  if (out) await page.waitForTimeout(400).then(() => page.screenshot({ path: `${out}/event-menu-1280.jpg`, type: 'jpeg' }))
  await pick('Pin to the top')
  await page.getByRole('heading', { name: 'Pinned' }).waitFor()
  assert.match(await page.locator('.event-card').first().innerText(), /Menu test study/)
  ok('"…" opens the menu, a pinned event comes first')

  await card('Menu test party').click({ button: 'right' })
  await pick('Mute')
  await card('Menu test party').getByLabel('Muted').waitFor()
  assert.equal((await rafi.db.rpc('my_chats', { p_tour: party })).data[0].muted, false)
  ok('right-click opens the menu, mute is only for me')

  await card('Menu test study').click({ button: 'right' })
  await pick('Unpin')
  await page.getByRole('heading', { name: 'Pinned' }).waitFor({ state: 'detached' })
  ok('unpinned')

  await card('Menu test tour').click({ button: 'right' })
  await menu().getByRole('button', { name: 'Leave' }).click()
  await menu().getByText('Leave this event?').waitFor()
  await menu().getByRole('button', { name: 'Keep it' }).click()
  await menu().getByRole('button', { name: 'Cancel event' }).click()
  await menu().getByRole('button', { name: 'Cancel event' }).click()
  await menu().waitFor({ state: 'detached' })
  await card('Menu test tour').getByText('Cancelled').waitFor()
  await card('Menu test tour').click({ button: 'right' })
  assert.equal(await menu().getByRole('button', { name: 'Cancel event' }).count() + await menu().getByRole('button', { name: 'Copy code' }).count(), 0)
  await menu().getByRole('button', { name: 'Delete event' }).click()
  await menu().getByRole('button', { name: 'Delete event' }).click()
  await card('Menu test tour').waitFor({ state: 'detached' })
  ok('leave, cancel and delete ask first; a cancelled event has no code to share')

  for (const [id, cost, thing] of [[party, 'Cake', 'Candles'], [study, 'Printing', 'Calculator']]) {
    for (const [tab, example] of [['costs', cost], ['check', thing], ['files', null]]) {
      await page.goto(`${pc.base}/events/${id}?tab=${tab}`)
      const panel = page.locator('.chat-panel')
      if (example) await panel.getByPlaceholder(example, { exact: true }).waitFor()
      else await panel.getByText('No files yet').waitFor()
      assert.doesNotMatch(await panel.innerText(), /ticket|hotel|bus /i)
    }
    await page.goto(`${pc.base}/events/${id}`)
    await page.getByRole('button', { name: /more|add|open the menu/i }).first().waitFor()
    assert.doesNotMatch(await page.locator('.chat-screen').innerText(), /ticket|hotel/i)
  }
  ok('party and study: own examples, no tickets or hotels')
  await pc.ctx.close()

  // ---------- phone, as a plain member: hold the card ----------
  const ph = await openContext(browser, { target, user: rafi, width: 375 })
  const p = await ph.ctx.newPage()
  await p.goto(ph.base + '/events')
  await card('Menu test party', p).scrollIntoViewIfNeeded()
  const box = await card('Menu test party', p).boundingBox()
  const touch = await ph.ctx.newCDPSession(p)
  await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: box.x + 90, y: box.y + 30 }] })
  await menu(p).waitFor()
  await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await p.waitForTimeout(400)
  assert.equal(new URL(p.url()).pathname, '/events', 'letting go does not open the event')
  assert.ok(await menu(p).isVisible(), 'letting go does not press a row of the menu')
  if (out) await p.screenshot({ path: `${out}/event-menu-375.jpg`, type: 'jpeg' })
  assert.equal(await menu(p).getByRole('button', { name: /Cancel event|Delete event/ }).count(), 0)
  ok('holding a card opens the menu; a member cannot cancel or delete')
  await menu(p).getByRole('button', { name: 'Leave' }).click()
  await menu(p).getByRole('button', { name: 'Leave' }).click()
  await card('Menu test party', p).waitFor({ state: 'detached' })
  ok('a member leaves from the menu')
  await ph.ctx.close()
} finally {
  for (const id of ids) await mitu.db.rpc('delete_tour', { p_tour: id }).then(() => {}, () => {})
  const { data } = await mitu.db.from('tours').select('id').in('id', ids)
  console.log(data?.length ? `NOT cleaned up: ${data.map((x) => x.id)}` : 'cleaned up')
  await browser.close()
}
