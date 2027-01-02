// Photos of a post, in a real browser with made-up answers: taken out, added, with a sticker, words, a drawing and a filter, while
// changing a post and while writing one; what is sent; how it looks in the feed and over the whole screen.
//   node scripts/e2e-edit-photos.mjs [dist|url]     OUT=<folder> for pictures
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { launch, openContext, signedIn } from './lib/look.mjs'

const { OUT } = process.env, user = await signedIn(), browser = await launch(), errors = []
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }
const reply = (r, body, status = 200) => r.fulfill({ status, contentType: 'application/json', headers: cors, body: JSON.stringify(body) })
const post = (fn) => (r) => (r.request().method() === 'OPTIONS' ? r.fulfill({ status: 200, headers: { ...cors, 'access-control-allow-methods': '*' } }) : fn(r))
const near = (a, b, d, what) => assert.ok(Math.abs(a - b) <= d, `${what}: ${a} and ${b}`)
try {
  const draw = await browser.newPage({ viewport: { width: 900, height: 600 } })
  await draw.setContent('<body style="margin:0;height:100vh;background:linear-gradient(90deg,#1c7a8c,#f2b53a)">')
  const wide = await draw.screenshot({ type: 'jpeg' })
  await draw.close()

  for (const [width, height, theme, lang] of [[375, 812, 'light', 'en'], [414, 896, 'dark', 'en'], [320, 640, 'light', 'bn'], [1280, 800, 'light', 'en']]) {
    const { ctx, base } = await openContext(browser, { target: process.argv[2] ?? 'dist', user, width, height, theme, lang })
    const page = await ctx.newPage()
    page.setDefaultTimeout(10000)
    page.on('pageerror', (e) => errors.push(e.message))
    const at = `${user.id}/mine/`
    let row = { id: 'mine', author_id: user.id, author_name: 'Mitu Rahman', author_avatar: null, circle_id: null, body: 'By the lake', audience: 'public', status: 'published', reject_reason: '', media: ['0.jpg', '1.jpg'].map((n) => ({ path: at + n, kind: 'photo', w: 900, h: 600 })), created_at: new Date().toISOString(), reactions: {}, my_reaction: null, comment_count: 0, extras: {}, social: { mentions: [], going: 0, im_going: false } }
    const sent = [], ups = []
    let made
    await page.route('**/rpc/feed_page', post((r) => reply(r, r.request().postDataJSON().p_before ? [] : [row])))
    await page.route('**/rpc/storage_room', post((r) => reply(r, 9e8)))
    await page.route('**/rpc/edit_feed_post', post((r) => {
      const a = r.request().postDataJSON()
      sent.push(a)
      row = { ...row, body: a.p_body, status: a.p_media?.some((m) => m.kind) ? 'pending' : 'published', media: a.p_media ? a.p_media.map((m) => row.media.find((o) => o.path === m.path) ?? m) : row.media, extras: { edited: new Date().toISOString(), ...(a.p_dress ? { dress: a.p_dress } : row.extras.dress ? { dress: row.extras.dress } : {}) } }
      return reply(r, row.extras)
    }))
    await page.route('**/rpc/create_feed_post', post((r) => reply(r, 'new')))
    await page.route('**/rpc/attach_feed_media', post((r) => reply(r, null)))
    await page.route('**/rpc/set_post_extras', post((r) => ((made = r.request().postDataJSON()), reply(r, null))))
    await page.route('**/functions/v1/feed-scan', post((r) => ((row = { ...row, status: 'published' }), reply(r, { status: 'published', reason: '' }))))
    await page.route('**/storage/v1/object/sign/feed-media', post((r) => reply(r, r.request().postDataJSON().paths.map((path) => ({ path, error: null, signedURL: `/object/sign/feed-media/${path}?token=x` })))))
    await page.route('**/storage/v1/object/sign/feed-media/**', (r) => r.fulfill({ contentType: 'image/jpeg', headers: cors, body: wide }))
    await page.route(/storage\/v1\/object\/feed-media\/.+/, post((r) => (ups.push(r.request().url().split('/').pop()), reply(r, { Key: 'x', Id: 'x' }))))
    await page.goto(base + '/')
    const en = lang === 'en', word = (a, b) => (en ? a : b)
    const card = page.locator('article').first()
    const openEdit = async () => {
      await card.locator('header button').last().click()
      await page.getByRole('button', { name: word('Edit post', 'পোস্ট বদলান') }).click()
      return page.getByRole('dialog', { name: word('Edit post', 'পোস্ট বদলান') })
    }
    const fits = async (what) => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), what)

    // take the second photo out, add a new one, and dress the first
    let sheet = await openEdit()
    await sheet.locator('li').nth(1).locator('button').last().click()
    await sheet.locator('input[type=file]').setInputFiles({ name: 'n.jpg', mimeType: 'image/jpeg', buffer: wide })
    assert.equal(await sheet.locator('li').count(), 2)
    await sheet.locator('li').first().locator('button').first().click()
    const editor = page.getByRole('dialog', { name: word('Edit photo', 'ছবি সাজান') })
    await page.waitForFunction(() => document.querySelector('.st-stage')?.style.aspectRatio) // the photo is there
    const stage = await editor.locator('.st-stage').boundingBox()
    near(stage.width / stage.height, 1.5, 0.02, 'the stage has the shape of the photo')
    const tools = editor.locator('div.flex.overflow-x-auto').last().locator('button')
    await tools.nth(1).click()
    await editor.locator('button', { hasText: word('Cha break', 'চায়ের বিরতি') }).first().click()
    await tools.nth(0).click()
    await editor.locator('textarea').fill('Our boat')
    const things = editor.locator('.st-placed')
    const box = await things.last().boundingBox()
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.down()
    await page.mouse.move(box.x + box.width / 2 + 20, box.y + box.height / 2 + stage.height * 0.25, { steps: 5 }); await page.mouse.up()
    assert.equal(await things.count(), 2, 'words dragged to the lower part of the photo stay')
    await tools.nth(2).click()
    await page.mouse.move(stage.x + stage.width * 0.2, stage.y + stage.height * 0.2); await page.mouse.down()
    await page.mouse.move(stage.x + stage.width * 0.8, stage.y + stage.height * 0.3, { steps: 8 }); await page.mouse.up()
    await tools.nth(3).click()
    await editor.getByRole('button', { name: word('Warm', 'উষ্ণ'), exact: true }).click()
    await fits('the editor fits')
    if (OUT) await page.screenshot({ path: join(OUT, `editor-${width}.png`) })
    await page.keyboard.press('Escape')
    await editor.waitFor({ state: 'detached' })
    assert.ok(await sheet.isVisible(), 'Escape closes only the editor')
    assert.equal(await sheet.locator('.dress-room').count(), 0, 'and changes nothing')
    // once more, kept this time
    await sheet.locator('li').first().locator('button').first().click()
    await tools.nth(1).click()
    await editor.locator('button', { hasText: word('Cha break', 'চায়ের বিরতি') }).first().click()
    await tools.nth(2).click()
    await page.mouse.move(stage.x + stage.width * 0.2, stage.y + stage.height * 0.7); await page.mouse.down()
    await page.mouse.move(stage.x + stage.width * 0.8, stage.y + stage.height * 0.8, { steps: 8 }); await page.mouse.up()
    await tools.nth(3).click()
    await editor.getByRole('button', { name: word('Warm', 'উষ্ণ'), exact: true }).click()
    await editor.getByRole('button', { name: word('Done', 'হয়েছে'), exact: true }).click()
    await editor.waitFor({ state: 'detached' })
    assert.ok((await sheet.locator('.dress-room .st-sticker').count()) === 1, 'the preview shows the sticker')
    await fits('the sheet fits')
    if (OUT) await page.screenshot({ path: join(OUT, `sheet-${width}.png`) })
    await sheet.getByRole('button', { name: word('Save changes', 'পরিবর্তন সেভ করুন') }).click()
    await sheet.waitFor({ state: 'detached' })
    const one = sent[0]
    assert.equal(one.p_media.length, 2)
    assert.deepEqual(one.p_media[0], { path: at + '0.jpg' }, 'a file that is up sends only its path')
    assert.match(one.p_media[1].path, /\/mine\/\d{14}\.jpg$/, 'a new one has a long number')
    assert.ok(ups.some((u) => /^\d{14}\.jpg/.test(u)), 'and was sent')
    assert.deepEqual(one.p_dress[0].overlays.map((o) => o.t).sort(), ['pen', 'sticker'])
    assert.equal(one.p_dress[0].filter, 'warm')
    assert.deepEqual(one.p_dress[1], {})
    // checked, up again, with the sticker in the feed and over the whole screen at the same place
    await card.locator('.dress-room .st-sticker').first().waitFor()
    await card.getByRole('button', { name: word('Comment', 'মন্তব্য') }).first().waitFor()
    await card.scrollIntoViewIfNeeded()
    await fits('the feed fits')
    if (OUT) await page.screenshot({ path: join(OUT, `feed-${width}.png`) })
    const place = async (img, thing) => { const a = await img.boundingBox(), b = await thing.boundingBox(); return [(b.x + b.width / 2 - a.x) / a.width, (b.y + b.height / 2 - a.y) / a.height, b.width / a.width] }
    const tile = card.locator('.look-tile').first()
    const small = await place(tile, tile.locator('.st-sticker'))
    near(small[0], 0.5, 0.03, 'middle'); near(small[1], 0.35, 0.05, 'height')
    await tile.click()
    const full = page.locator('.full-slide').first()
    await full.locator('.st-sticker').waitFor()
    const big = await place(full.locator('.dress-box'), full.locator('.st-sticker'))
    near(big[0], small[0], 0.03, 'same place'); near(big[1], small[1], 0.05, 'same height'); near(big[2], small[2], 0.05, 'same size for the photo')
    if (OUT) await page.screenshot({ path: join(OUT, `full-${width}.png`) })
    await page.keyboard.press('Escape')

    // writing a new post: the same editor
    if (en) {
      await page.getByRole('button', { name: /What's on your mind/ }).first().click()
      const make = page.getByRole('dialog', { name: 'Create a post' })
      await make.locator('input[type=file]').first().setInputFiles({ name: 'n.jpg', mimeType: 'image/jpeg', buffer: wide })
      await make.getByRole('button', { name: 'Edit photo 1' }).click()
      await tools.nth(1).click()
      await editor.locator('button', { hasText: 'Food' }).first().click()
      await editor.getByRole('button', { name: 'Done' }).click()
      await make.locator('.dress-room .st-sticker').waitFor()
      if (OUT) await page.screenshot({ path: join(OUT, `new-${width}.png`) })
      await make.getByRole('button', { name: 'Post', exact: true }).click()
      await page.waitForFunction(() => !document.querySelector('[role=dialog]'))
      for (let i = 0; i < 50 && !made; i++) await page.waitForTimeout(100)
      assert.equal(made.p_extras.dress[0].overlays[0].v, 'food', 'a new post takes its stickers along')
    }
    console.log(`✔ ${width}x${height} ${theme} ${lang}`)
    await ctx.close()
  }
  assert.deepEqual(errors, [])
  console.log('all good')
} finally {
  await browser.close()
}
