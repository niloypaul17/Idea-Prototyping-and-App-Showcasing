// Tuition for real, with two people: an ad is written, found with the filters, answered in the private chat, and deleted.
//   node scripts/e2e-tuition.mjs [dist|url]     OUT=<folder> W=390 H=844 THEME=dark for pictures
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { launch, openContext, signedIn } from './lib/look.mjs'

const { OUT, W = 390, H = 844, THEME = 'light' } = process.env
const [mitu, rafi] = await Promise.all([signedIn(), signedIn('rafi.demo@haatmilao.test')])
const browser = await launch(), errors = [], title = `Test tutor ${Date.now() % 1e6}`
const open = async (user) => {
  const { ctx, base } = await openContext(browser, { target: process.argv[2] ?? 'dist', user, width: +W, height: +H, theme: THEME })
  const page = await ctx.newPage()
  page.setDefaultTimeout(15000)
  page.on('pageerror', (e) => errors.push(e.message))
  return { page, base }
}
const shot = (page, n) => OUT && page.waitForTimeout(300).then(() => page.screenshot({ path: join(OUT, `tuition-${n}-${W}-${THEME}.png`), fullPage: n === 'new' }))
const ok = (m) => console.log(`✔ ${m}`)
let id = ''
try {
  const [a, b] = await Promise.all([open(mitu), open(rafi)])
  await a.page.goto(`${a.base}/opportunities?kind=tuition`)
  await a.page.locator('main').getByRole('link', { name: 'Post', exact: true }).click()
  await a.page.getByRole('radio', { name: 'Tutor wanted' }).waitFor()
  await a.page.getByLabel('Title').fill(title)
  await a.page.getByLabel('Area').fill('Kuril')
  await a.page.getByRole('button', { name: 'Post it' }).click()
  await a.page.getByText('Choose at least one subject.').waitFor()
  await a.page.getByRole('button', { name: 'Physics', exact: true }).click()
  await a.page.getByLabel('Another subject').fill('Higher maths')
  await a.page.getByLabel('Another subject').press('Enter')
  await a.page.getByLabel('Pay per month').fill('6000')
  await a.page.getByRole('combobox', { name: /^Tutor/ }).selectOption('female')
  await shot(a.page, 'new')
  await a.page.getByRole('button', { name: 'Post it' }).click()
  await a.page.getByRole('dialog').getByText('Share it?').waitFor()
  id = new URL(a.page.url()).pathname.split('/')[2]
  await a.page.getByRole('dialog').getByRole('button', { name: 'Story', exact: true }).click()
  await a.page.locator('.st-stage img').waitFor()
  await shot(a.page, 'story')
  ok('an ad is written, checked and offered as a post or story')

  await b.page.goto(`${b.base}/opportunities?kind=tuition`)
  const ad = b.page.getByRole('link', { name: new RegExp(title) })
  await ad.waitFor()
  for (const [label, wrong, right] of [['Kind of ad', 'teach', 'wanted'], ['Class', 'hsc', 'ssc'], ['Where', 'remote', 'onsite'], ['Pay per month', '8000', '4000']]) {
    await b.page.getByLabel(label, { exact: true }).selectOption(wrong)
    await ad.waitFor({ state: 'detached' })
    await b.page.getByLabel(label, { exact: true }).selectOption(right)
    await ad.waitFor()
  }
  await b.page.locator('main').getByLabel('Search').fill('higher maths')
  await ad.waitFor()
  await shot(b.page, 'list')
  ok('kind, class, place, pay and subject find it')
  await ad.click()
  await b.page.getByText('Never pay in advance').waitFor()
  await shot(b.page, 'ad')
  await b.page.getByLabel('Your message').fill('I study physics. Is Sunday fine?')
  await b.page.getByRole('button', { name: 'Send message' }).click()
  await b.page.getByText('Your chat about this ad').waitFor()
  await a.page.goto(`${a.base}/opportunities/${id}`)
  await a.page.getByRole('button', { name: /^Chat with Rafi/ }).click()
  await a.page.getByText('Is Sunday fine?').first().waitFor()
  ok('both have the private chat')
  assert.deepEqual(errors, [])
} finally {
  const { data } = await mitu.db.from('listings').delete().like('title', 'Test tutor %').eq('poster_id', mitu.id).select('id')
  await mitu.db.from('notifications').delete().like('body', `%${title}%`)
  console.log(`deleted ${data?.length ?? 0} test ad`)
  await browser.close()
}
