// "Share it?" after making something, the cards in posts, and a private event from the link to the chat, with two people. The
// event is real and deleted at the end; the posts are made up in the browser, nothing is posted.
//   node scripts/e2e-share-events.mjs [dist|url]      OUT=<folder> saves pictures, W=390 THEME=dark HL=bn
import assert from 'node:assert/strict'
import { launch, openContext, signedIn } from './lib/look.mjs'

const { OUT, W = 390, THEME = 'light' } = process.env
const [mitu, rafi] = await Promise.all([signedIn(), signedIn('rafi.demo@haatmilao.test')])
const browser = await launch(), errors = [], title = `Test evening ${Date.now() % 1e6}`
const ok = (m) => console.log(`✔ ${m}`)
const open = async (user) => {
  const { ctx, base } = await openContext(browser, { target: process.argv[2] ?? 'dist', user, width: +W, height: 844, theme: THEME })
  const page = await ctx.newPage()
  page.setDefaultTimeout(15000)
  page.on('pageerror', (e) => errors.push(e.message))
  return { page, base }
}
const shot = (page, n) => OUT && page.waitForTimeout(350).then(() => page.screenshot({ path: `${OUT}/${n}-${W}-${THEME}.png` }))
let id = ''
try {
  const [a, b] = await Promise.all([open(mitu), open(rafi)])
  // ---- the cards, every state
  const card = (state, event, more = {}) => ({ id: `p-${event.kind}-${state}`, author_id: 'x', author_name: 'Nusrat Jahan', author_avatar: null, circle_id: null, body: `card-${event.kind}-${state}.`, audience: 'public', status: 'published', reject_reason: '', media: [], created_at: new Date().toISOString(), reactions: {}, my_reaction: null, comment_count: 0, extras: { event }, social: { mentions: [], going: 0, im_going: false, card: { state, ...more } } })
  const ref = '00000000-0000-4000-8000-000000000009'
  const rows = [
    card('join', { kind: 'tour', ref, title: 'old name' }, { title: 'Sajek weekend with the whole third semester', at: '2027-02-05', type: 'tour', place: 'Sajek' }),
    card('ask', { kind: 'tour', ref, title: 'Rooftop dinner' }, { title: 'Rooftop dinner', at: '2027-02-05', type: 'party', by: 'Mitu' }),
    card('asked', { kind: 'tour', ref, title: 'Rooftop dinner' }, { title: 'Rooftop dinner', type: 'party' }),
    card('closed', { kind: 'tour', ref, title: 'Gone' }),
    card('open', { kind: 'help', ref, title: 'Calculus' }, { title: 'Calculus before Sunday', type: 'ask' }),
    card('members', { kind: 'help', ref, title: 'Umbrella' }, { title: 'An umbrella', type: 'ask', community: 'AIUB Campus' }),
    card('open', { kind: 'job', ref, title: 'Shop assistant' }, { title: 'Shop assistant', place: 'Kuril', pay: '৳15,000' }),
    card('open', { kind: 'to_let', ref, title: 'Room' }, { title: 'One room in a quiet flat', place: 'Bashundhara', rent: 6500 }),
  ]
  await a.page.route('**/rpc/feed_page', (r) => (r.request().method() === 'OPTIONS' ? r.fallback() : r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(r.request().postDataJSON().p_before ? [] : rows) })))
  await a.page.goto(a.base)
  const post = (r) => a.page.locator('article', { hasText: r.body })
  await post(rows[0]).waitFor()
  assert.ok(await post(rows[0]).getByText('Sajek weekend with').isVisible(), 'the name comes from the row, not from the post')
  for (const [i, name] of [[0, 'Join'], [1, 'Ask to join'], [2, 'Take my request back']]) assert.ok(await post(rows[i]).getByRole('button', { name, exact: true }).isVisible(), name)
  for (const [i, name] of [[4, 'I can help'], [6, 'Apply'], [7, 'See the room']]) assert.ok(await post(rows[i]).getByRole('link', { name, exact: true }).isVisible(), name)
  assert.equal(await post(rows[3]).getByRole('button', { name: /join/i }).count(), 0)
  assert.ok(await post(rows[3]).getByText('Closed', { exact: true }).isVisible())
  assert.ok(await post(rows[5]).getByText('Only members of AIUB Campus can open it.').isVisible())
  for (const [i, n] of [[1, 'cards-1'], [5, 'cards-2']]) { await post(rows[i]).scrollIntoViewIfNeeded(); await shot(a.page, n) }
  ok('cards show the real name and state, each with its own button')

  // ---- a new private event, and "Share it?"
  await a.page.goto(`${a.base}/events/new?type=other`)
  await a.page.getByPlaceholder('Football on Friday').fill(title)
  await a.page.getByRole('radio', { name: /^Private/ }).click()
  await shot(a.page, 'new-event')
  await a.page.getByRole('button', { name: 'Create', exact: true }).last().click()
  const sheet = a.page.getByRole('dialog')
  await sheet.getByText('Share it?').waitFor()
  id = new URL(a.page.url()).pathname.split('/')[2]
  await shot(a.page, 'share-it')
  await sheet.getByRole('button', { name: 'Post', exact: true }).click()
  await a.page.getByRole('dialog', { name: 'Create a post' }).waitFor()
  assert.equal(await a.page.getByRole('dialog').locator('textarea').inputValue(), `Come along: ${title}`)
  await a.page.getByRole('button', { name: `Remove event ${title}` }).waitFor() // the event is attached
  await a.page.keyboard.press('Escape')
  await a.page.reload()
  await a.page.waitForTimeout(1500)
  assert.equal(await a.page.getByText('Share it?').count(), 0, 'not again after a reload')
  await a.page.goto(`${a.base}/events/${id}?tab=settings`)
  assert.equal(await a.page.getByRole('radio', { name: /^Private/ }).getAttribute('aria-checked'), 'true')
  await shot(a.page, 'settings')
  await a.page.getByRole('button', { name: 'Share it in a post or story' }).click()
  await sheet.getByRole('button', { name: 'Story', exact: true }).click()
  await a.page.locator('.st-stage img').waitFor()
  await shot(a.page, 'story')
  ok('a new event offers a post or a story, once; the button stays in its settings')

  // ---- the link: ask, take back, ask, approve in the notification, inside
  const { data: row } = await mitu.db.from('tours').select('invite_code').eq('id', id).single()
  await b.page.goto(`${b.base}/events/join/${row.invite_code}#k=${'a'.repeat(43)}`)
  await b.page.getByText('Private: the admin says yes first').waitFor()
  assert.equal(await b.page.getByText(/people so far|person so far/).count(), 0, 'no number of people')
  await b.page.getByRole('button', { name: 'Ask to join' }).click()
  await b.page.getByText('Waiting for approval').waitFor()
  await shot(b.page, 'waiting')
  await b.page.getByRole('button', { name: 'Take my request back' }).click()
  await b.page.getByRole('button', { name: 'Ask to join' }).click()
  await b.page.getByText('Waiting for approval').waitFor()
  ok('the link of a private event asks, and the request can be taken back')
  await a.page.goto(`${a.base}/events/${id}?tab=people`)
  await a.page.getByText('Asking to join').waitFor()
  await a.page.goto(`${a.base}/notifications`)
  await a.page.getByRole('button', { name: 'Approve' }).first().waitFor()
  await shot(a.page, 'approve')
  await a.page.getByRole('button', { name: 'Approve' }).first().click()
  await a.page.getByText('Approved', { exact: true }).first().waitFor()
  await b.page.goto(`${b.base}/notifications`)
  await b.page.getByText(`You were added to ${title}.`).waitFor()
  await b.page.goto(`${b.base}/events/${id}`)
  await b.page.getByText(title).first().waitFor()
  ok('approved: the person is told and is inside')

  // ---- removed: cannot come straight back
  await mitu.db.rpc('remove_tour_member', { p_tour: id, p_user: rafi.id })
  const again = await rafi.db.rpc('join_event', { p_code: row.invite_code })
  assert.match(again.error?.message ?? '', /24 hours/)
  ok('somebody who was removed cannot come straight back')

  // ---- open, shown in a community
  await a.page.goto(`${a.base}/events/${id}?tab=settings`)
  await a.page.getByRole('radio', { name: /^Open/ }).click()
  await a.page.locator('select').last().selectOption({ index: 1 })
  await a.page.waitForTimeout(800)
  await b.page.goto(`${b.base}/events`)
  await b.page.getByText(title).waitFor()
  await shot(b.page, 'happening')
  ok('an open event is listed for its community')

  // ---- the same button on a request, a job, a room and a game that are there now
  const one = async (q) => (await q.limit(1)).data?.[0]
  const things = {
    request: await one(mitu.db.from('posts').select('id, title').eq('author_id', mitu.id).eq('status', 'open')).then((x) => x && [`/post/${x.id}`, x.title]),
    job: await one(mitu.db.from('listings').select('id, title').eq('active', true).neq('kind', 'to_let')).then((x) => x && [`/opportunities/${x.id}`, x.title]),
    room: await one(mitu.db.from('listings').select('id, title').eq('active', true).eq('kind', 'to_let')).then((x) => x && [`/to-let/${x.id}`, x.title]),
    game: await one(mitu.db.from('hub_games').select('id, title').eq('status', 'approved')).then((x) => x && [`/games/g/${x.id}`, x.title]),
  }
  // all ads there now are examples, which nobody can share: this browser takes them for real ones, the room with a photo
  await a.page.route(/rest\/v1\/listings\?/, async (r) => {
    if (r.request().method() !== 'GET') return r.fallback()
    const res = await r.fetch(), real = (l) => ({ ...l, is_demo: false, photos: l.kind === 'to_let' ? ['test/room.png'] : [] })
    const json = await res.json()
    await r.fulfill({ response: res, json: Array.isArray(json) ? json.map(real) : real(json) })
  })
  const room = await a.page.screenshot()
  await a.page.route('**/listing-photos/test/room.png', (r) => r.fulfill({ contentType: 'image/png', headers: { 'access-control-allow-origin': '*' }, body: room }))
  for (const [what, found] of Object.entries(things)) {
    if (!found) { console.log(`- NOT checked: no open ${what} there now`); continue }
    await a.page.goto(a.base + found[0])
    await a.page.locator('main button', { hasText: /^\s*(Share|Share it in a post or story)\s*$/ }).or(a.page.getByRole('button', { name: 'Share it in a post or story' })).first().click()
    await a.page.getByRole('dialog').getByRole('button', { name: 'Story', exact: true }).click()
    await a.page.locator('.st-stage img').waitFor()
    await shot(a.page, `story-${what}`)
    ok(`a ${what} opens as a story`)
  }
  assert.deepEqual(errors, [])
} finally {
  if (id) {
    const { error } = await mitu.db.rpc('delete_tour', { p_tour: id })
    console.log(error ? `NOT deleted: ${error.message}` : 'the test event is deleted')
  }
  for (const u of [mitu, rafi]) await u.db.from('notifications').delete().like('body', `%${title}%`)
  await browser.close()
}
