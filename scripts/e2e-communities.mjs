// The chooser at the top (one community or All), the three tabs of the feed, "For: ..." where one community is needed, and a
// post without a community. The post is for the demo user only and is deleted at the end.
//   node scripts/e2e-communities.mjs [dist|url]      SHOTS=<folder> saves pictures
import { launch, openContext, signedIn } from './lib/look.mjs'

const ok = (c, what) => { if (!c) throw new Error(`FAILED: ${what}`); console.log(`ok  ${what}`) }
const user = await signedIn()
const words = `Only a test ${Date.now()}`
const browser = await launch()
try {
  const { ctx, base } = await openContext(browser, { target: process.argv[2] ?? 'dist', user, width: 390, height: 844 })
  const page = await ctx.newPage()
  page.setDefaultTimeout(15000)
  const shot = (n) => process.env.SHOTS && page.screenshot({ path: `${process.env.SHOTS}/${n}.png` })
  const asked = [] // what the feed asks the database for
  page.on('request', (r) => r.url().endsWith('/rpc/feed_page') && asked.push(r.postDataJSON()))
  const { data: mine } = await user.db.from('circles').select('id, name, circle_members!inner(user_id)').eq('circle_members.user_id', user.id).order('name')
  // the demo people are in one community: a second one exists in this browser only
  const second = { ...mine[0], id: '00000000-0000-4000-8000-000000000002', name: 'Second Community' }
  mine.push(second)
  await ctx.route(/rest\/v1\/circles\?.*circle_members/, async (r) => {
    const res = await r.fetch()
    await r.fulfill({ response: res, json: [...(await res.json()), { ...second, kind: 'campus', code: 'X', center_lat: null, center_lng: null }] })
  })
  const choose = async (name) => {
    await page.locator('header button[aria-expanded]').first().click()
    await page.getByRole('list', { name: 'Your communities' }).getByRole('button', { name, exact: true }).click()
  }
  const lastAsk = async (want) => { for (let i = 0; i < 50 && !want(asked.at(-1) ?? {}); i++) await page.waitForTimeout(100); return want(asked.at(-1) ?? {}) }

  await page.goto(base)
  await page.getByRole('radio', { name: 'Public' }).waitFor()
  ok(await page.locator('header').getByText('All communities').isVisible(), 'a new visit starts on All communities')
  ok(await lastAsk((a) => a.p_scope === 'public' && a.p_circle === null), 'Public opens first, without a limit')
  for (const [tab, scope] of [['Handshakes', 'handshake'], ['Following', 'following'], ['Public', 'public']]) {
    await page.getByRole('radio', { name: tab }).click()
    ok(await lastAsk((a) => a.p_scope === scope), `${tab} tab`)
  }
  await shot('feed-all')

  await page.goto(`${base}/nearby`)
  const row = page.locator('main label', { hasText: 'For' }).filter({ has: page.locator('select') })
  await row.waitFor()
  await shot('help-all')
  const other = mine.at(-1)
  await row.locator('select').selectOption(other.id)
  ok((await row.innerText()).includes(other.name), 'Help: another community can be picked')
  ok(await page.locator('header').getByText('All communities').isVisible(), 'the chooser at the top stays on All')

  await page.goto(`${base}/?post=1`)
  const sheet = page.getByRole('dialog')
  await sheet.getByRole('textbox').first().fill(words)
  await sheet.getByRole('button', { name: /^My community/ }).click()
  ok(await sheet.getByLabel('Which community?').isVisible(), 'My community asks which one')
  await shot('composer')
  await sheet.getByRole('button', { name: /^Only me/ }).click()
  await sheet.getByRole('checkbox').uncheck() // no AI check for this
  await sheet.getByRole('button', { name: 'Post', exact: true }).click()
  await page.locator('article, li, section').getByText(words).first().waitFor()
  const { data: row1 } = await user.db.from('feed_posts').select('circle_id, audience').eq('body', words).single()
  ok(row1.circle_id === null && row1.audience === 'private', 'with All a post has no community')

  await choose(mine[0].name)
  ok(await lastAsk((a) => a.p_circle === mine[0].id), 'one community limits the feed')
  await page.getByText(words).first().waitFor({ state: 'detached', timeout: 8000 }).catch(() => {}) // until the new list is drawn
  ok(!(await page.getByText(words).count()), 'and the post without a community is not in it')
  await page.goto(`${base}/nearby`)
  await page.locator('main h1').waitFor()
  ok(!(await row.count()), 'no "For" row when a community is chosen')
  console.log('all good')
} finally {
  const { data } = await user.db.from('feed_posts').select('id').eq('body', words)
  for (const p of data ?? []) await user.db.rpc('delete_feed_post', { p_id: p.id })
  await browser.close()
}
