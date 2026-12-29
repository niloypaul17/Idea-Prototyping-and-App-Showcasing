// Change my own post, in a real browser with made-up answers: the menu, the sheet, the new words, "Edited", an error, and that
// other people's posts have no such button.   node scripts/e2e-edit-post.mjs [dist|url]     OUT=<folder> for pictures
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { launch, openContext, signedIn } from './lib/look.mjs'

const { OUT } = process.env, user = await signedIn(), browser = await launch(), errors = []
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }
const row = (id, author, name) => ({ id, author_id: author, author_name: name, author_avatar: null, circle_id: null, body: `Words of ${id}`, audience: 'public', status: 'published', reject_reason: '', media: [], created_at: new Date().toISOString(), reactions: {}, my_reaction: null, comment_count: 0, extras: {}, social: { mentions: [], going: 0, im_going: false } })
try {
  for (const [width, height, theme] of [[320, 640, 'light'], [375, 812, 'dark'], [414, 896, 'light'], [1280, 800, 'light']]) {
    const { ctx, base } = await openContext(browser, { target: process.argv[2] ?? 'dist', user, width, height, theme })
    const page = await ctx.newPage()
    page.setDefaultTimeout(10000)
    page.on('pageerror', (e) => errors.push(e.message))
    let sent, saved = {}, fail = true
    await page.route('**/rpc/feed_page', (r) => (r.request().method() === 'OPTIONS' ? r.fallback() : r.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(r.request().postDataJSON().p_before ? [] : [{ ...row('mine', user.id, 'Mitu Rahman'), ...(r.request().postDataJSON().p_post ? saved : {}) }, row('theirs', 'someone', 'Nusrat Jahan'), ...Array.from({ length: 8 }, (_, i) => row(`more${i}`, 'someone', 'Nusrat Jahan'))]) })))
    await page.route('**/rpc/edit_feed_post', (r) => {
      if (r.request().method() === 'OPTIONS') return r.fallback()
      sent = r.request().postDataJSON()
      if (!fail) saved = { body: sent.p_body, audience: sent.p_audience, extras: { edited: '2026-12-29T10:00:00+00:00' } }
      return fail ? r.fulfill({ status: 400, contentType: 'application/json', headers: cors, body: JSON.stringify({ code: 'P0001', message: 'Post not found' }) }) : r.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify({ edited: '2026-12-29T10:00:00+00:00' }) })
    })
    await page.goto(base + '/')
    const card = (words) => page.locator('article').filter({ hasText: words }), dots = (c) => c.getByRole('button', { name: 'More for this post' })
    await dots(card('Words of theirs')).click()
    assert.equal(await page.getByRole('button', { name: 'Edit post' }).count(), 0, "not on other people's posts")
    await dots(card('Words of theirs')).click()
    await dots(card('Words of mine')).click()
    await page.getByRole('button', { name: 'Edit post' }).click()
    const sheet = page.getByRole('dialog', { name: 'Edit post' }), box = sheet.locator('textarea'), save = sheet.getByRole('button', { name: 'Save changes' })
    assert.equal(await box.inputValue(), 'Words of mine')
    await box.fill('  ')
    assert.ok(await save.isDisabled(), 'an empty post cannot be saved')
    await box.fill('Better words')
    await sheet.getByRole('button', { name: /Handshakes only/ }).click()
    await page.waitForTimeout(350)
    if (OUT) await page.screenshot({ path: join(OUT, `edit-${width}.png`) })
    const seen = await save.boundingBox()
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth) && seen.x >= 0 && seen.x + seen.width <= width, 'nothing sticks out')
    await save.click()
    await sheet.getByRole('alert').waitFor()
    assert.equal(await box.inputValue(), 'Better words', 'the words are kept after an error')
    fail = false
    await save.click()
    await sheet.waitFor({ state: 'detached' })
    assert.deepEqual([sent.p_body, sent.p_audience, sent.p_circle], ['Better words', 'handshake', null])
    await card('Better words').getByText('Edited').waitFor()
    // far away and back: the card is made again, from the old list
    await page.evaluate(() => scrollTo(0, 99999)); await page.waitForTimeout(500)
    await page.evaluate(() => scrollTo(0, 0))
    await card('Better words').getByText('Edited').waitFor()
    if (OUT) await page.screenshot({ path: join(OUT, `edited-${width}.png`) })
    console.log(`✔ ${width}x${height} ${theme}`)
    await ctx.close()
  }
  assert.deepEqual(errors, [])
  console.log('all good')
} finally {
  await browser.close()
}
