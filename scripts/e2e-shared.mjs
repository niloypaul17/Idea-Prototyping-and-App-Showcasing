// A shared link without an account, in a real browser with made-up answers: the post is there, nothing of the app works, the
// two buttons lead to sign in and sign up, nothing overlaps or sticks out, on phones, tablets and PCs.
//   node scripts/e2e-shared.mjs [dist|url]     OUT=<folder> for pictures
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { launch, openContext } from './lib/look.mjs'

const { OUT } = process.env, id = '0b1f6a52-3c1e-4f6d-9a51-2f0c9f0d7e11'
const pic = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="900" height="1200"><rect width="900" height="1200" fill="#6fa37a"/><circle cx="450" cy="600" r="260" fill="#f4c36a"/></svg>')
const post = (body, more = {}) => ({ id, author_id: 'x', author_name: 'Nusrat Jahan', author_avatar: null, body, audience: 'public', status: 'published', media: [{ path: 'p/0.jpg', kind: 'photo', w: 900, h: 1200 }], created_at: new Date(Date.now() - 7200e3).toISOString(), reactions: { like: 3, love: 1 }, comment_count: 2, extras: {}, social: { mentions: [{ id, name: 'Rafi Hasan', shook: true }], going: 0, im_going: false }, ...more })
const THINGS = {
  [`/feed/${id}`]: post('Our club cleaned the lake today. #campus'),
  [`/feed/${id}?long`]: post('A long story. '.repeat(260), { media: [] }),
  [`/feed/${id}?blur`]: post('Look', { extras: { blur: 'sexual' } }),
  '/events/join/AB12CD34': { event: { kind: 'tour', ref: id, title: 'Tea garden trip' }, card: { title: 'Tea garden trip', at: '2027-02-01', type: 'tour', place: 'Sylhet', state: 'join' }, details: '' },
  [`/opportunities/${id}`]: { event: { kind: 'job', ref: id, title: 'Shop helper' }, card: { title: 'Shop helper', place: 'Kuril', pay: '৳8000', state: 'open' }, details: 'Mornings only.\nCall in the app.' },
  [`/post/${id}`]: null,
}
const browser = await launch(), errors = []
try {
  for (const [width, height, theme, lang] of [[320, 640, 'light', 'en'], [375, 812, 'dark', 'bn'], [414, 896, 'light', 'bn'], [820, 1180, 'dark', 'en'], [1440, 900, 'light', 'en']]) {
    const { ctx, base } = await openContext(browser, { target: process.argv[2] ?? 'dist', width, height, theme, lang })
    const page = await ctx.newPage()
    page.setDefaultTimeout(12000)
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
    let now, asked = []
    page.on('request', (r) => /\/(rest|storage)\/v1\//.test(r.url()) && asked.push(r.url()))
    await page.route('**/functions/v1/shared', (r) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: JSON.stringify({ item: now, hours: 2, links: { 'p/0.jpg': pic } }) }))
    for (const [path, thing] of Object.entries(THINGS)) {
      now = thing
      await page.goto(base + path)
      const bar = page.locator('a[href="/login"]'), up = page.locator('a[href="/login?mode=signup"]')
      await bar.waitFor()
      await page.locator(thing ? 'article' : '[data-empty]').waitFor()
      await page.waitForTimeout(250)
      const look = () => page.evaluate(() => {
        const r = (q) => document.querySelector(q)?.getBoundingClientRect()
        const panel = document.querySelector('a[href="/login"]').parentElement.parentElement.getBoundingClientRect(), body = r('article') ?? r('[data-empty]')
        return { wide: document.documentElement.scrollWidth - innerWidth, gap: panel.top - Math.min(body.bottom, r('main').bottom), end: innerHeight - panel.bottom, head: body.top - r('header').bottom, long: body.bottom > r('main').bottom + 1, page: document.documentElement.scrollHeight - innerHeight }
      })
      if (OUT) await page.screenshot({ path: join(OUT, `shared-${width}-${Object.keys(THINGS).indexOf(path)}.png`) })
      const first = await look()
      assert.ok(first.end >= 0 && first.gap >= 8 && first.gap <= 24 && first.page <= 0 && first.head <= 60, `${width} ${path}: the buttons are in sight at once, under the post: ${JSON.stringify(first)}`)
      await page.evaluate(() => document.querySelector('main').scrollTo(0, 99999))
      await page.waitForTimeout(100)
      const a = await look()
      assert.ok(a.wide <= 0 && a.gap >= 8 && a.gap <= 24 && !a.long, `${width} ${path}: ${JSON.stringify(a)}`)
      if (path.endsWith('?long')) assert.ok(first.long, 'a long post can be read to its end')
      if (path === `/feed/${id}`) {
        for (const what of await page.locator('article a[href^="/"], article .grid-cols-3 button').all()) await what.click()
        assert.equal(new URL(page.url()).pathname, path, 'nothing leads anywhere')
        await page.locator('.look-whole button').click()
        await page.locator('.full-media img').waitFor()
        await page.keyboard.press('Escape')
        await page.locator('.full-media').waitFor({ state: 'detached' })
        assert.deepEqual(asked, [], 'no other question to the server')
      }
      if (path.endsWith('?blur')) {
        await page.locator('.bg-black\\/70').click()
        await page.locator('.look-whole button').waitFor()
      }
      if (path.startsWith('/events')) {
        await page.locator('article button').click()
        assert.equal(new URL(page.url()).pathname, path, 'Join asks to log in')
        await up.click()
        await page.waitForURL('**/login?mode=signup')
        await page.goBack()
        await bar.click()
        await page.waitForURL('**/login')
        assert.equal(await page.evaluate(() => sessionStorage.getItem('hm-after-login')), path)
      }
    }
    await page.goto(base + '/wallet')
    await page.waitForURL('**/welcome')
    console.log(`✔ ${width}x${height} ${theme} ${lang}`)
    await ctx.close()
  }
  assert.deepEqual(errors, [])
  console.log('all good')
} finally {
  await browser.close()
}
