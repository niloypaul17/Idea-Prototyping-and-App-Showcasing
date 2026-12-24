// Browser check of how Haatmilao AI opens and answers: node scripts/e2e-ai-panel.mjs [dist|url] [folder for pictures]
// A burst of light at the bottom edge, then a small chat at the bottom middle; Esc and a press outside close
// it; with "reduce motion" nothing moves. A question gets its whole answer and a button to the page; only "open games"
// goes there by itself. The answers are pretend ones, so it uses none of the free AI limit.
import assert from 'node:assert/strict'
import { launch, signedIn, openContext } from './lib/look.mjs'

const [target = 'dist', out] = process.argv.slice(2)
const user = await signedIn()
const browser = await launch()
const ok = (what) => console.log('✔', what)
const AI = '[aria-label="Open Haatmilao AI"]:visible'
const REPLY = 'Tap Add on the Games page, then pick your file. A person looks at it before others can play it.'

async function start(width, height, theme, path, options = {}) {
  const { ctx, base } = await openContext(browser, { target, user, width, height, theme })
  const page = await ctx.newPage()
  if (options.still) await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.route('**/functions/v1/ai-assistant', (r) =>
    r.request().method() === 'OPTIONS' ? r.continue() : r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, json: { reply: REPLY, action: { type: 'navigate', to: '/games' }, suggestions: ['What files can I add?'] } }),
  )
  await page.goto(base + path)
  await page.locator(AI).waitFor()
  await page.waitForTimeout(3000) // the page has settled and the light is ready
  return { ctx, page, chat: page.getByRole('dialog', { name: 'Haatmilao AI' }) }
}

try {
  // 1. frames on a phone slowed down 4 times: runs alone, so nothing else disturbs the count
  {
    const { ctx, page, chat } = await start(375, 812, 'light', '/')
    await (await ctx.newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: 4 })
    const count = (event) => page.evaluate((event) => new Promise((done) => {
      const t = []
      const tick = (x) => { t.push(x); if (x - t[0] < 1300) requestAnimationFrame(tick); else done(t.slice(1).map((y, i) => y - t[i])) }
      if (event) addEventListener(event, () => requestAnimationFrame(tick)); else requestAnimationFrame(tick)
    }), event)
    const before = await count()
    const run = count('hm-open-assistant')
    await page.locator(AI).click()
    const gaps = (await run).sort((a, b) => a - b)
    await chat.waitFor()
    console.log(`  slowed phone: ${gaps.length} frames in 1.3 s (${before.length} before the press), middle ${gaps[gaps.length >> 1].toFixed(1)} ms, slowest ${gaps.at(-1).toFixed(0)} ms`)
    await ctx.close()
  }
  // 2. every size at the same time
  await Promise.all([[375, 812, 'light'], [414, 896, 'dark'], [1280, 800, 'dark'], [1440, 900, 'light'], [1920, 1080, 'light']].map(async ([width, height, theme]) => {
    const { ctx, page, chat } = await start(width, height, theme, '/')
    const phone = width < 1024
    await page.locator(AI).click()
    await chat.waitFor()
    assert.ok(await page.evaluate(() => !!document.querySelector('.ai-lit')), 'the light plays')
    await page.waitForFunction(() => !document.querySelector('.ai-wave') && document.getAnimations().every((a) => !['ai-open', 'ai-deal'].includes(a.animationName) || a.playState !== 'running'))
    const box = await page.locator('.ai-panel').boundingBox()
    assert.ok(box.width <= 360 && box.height <= 440, `small: ${box.width} x ${box.height}`)
    assert.ok(Math.abs(box.x + box.width / 2 - width / 2) < 1.5 && Math.abs(box.y + box.height + 10 - height) < 1.5, `bottom middle: ${JSON.stringify(box)}`)
    if (out) await page.screenshot({ path: `${out}/ai-${width}-${theme}.jpg`, type: 'jpeg' })
    if (phone) await page.mouse.click(width / 2, 40)
    else await page.keyboard.press('Escape')
    await chat.waitFor({ state: 'detached' })
    ok(`${width} px: a small chat at the bottom middle, and it closes`)
    await ctx.close()
  }))
  // 3. a question is answered in full and stays; "open games" goes there; reduce motion
  await Promise.all([
    (async () => {
      const { ctx, page, chat } = await start(375, 812, 'light', '/')
      await page.locator(AI).click()
      const input = chat.getByLabel('Your question')
      await input.fill('How do I upload a game?')
      await input.press('Enter')
      const button = chat.getByRole('button', { name: 'Open Games' })
      await button.waitFor()
      await page.waitForTimeout(2500)
      assert.equal(new URL(page.url()).pathname, '/')
      assert.ok((await chat.innerText()).includes(REPLY))
      await chat.getByRole('button', { name: 'What files can I add?' }).waitFor()
      ok('a question: the whole answer stays, with buttons to choose from')
      await button.click()
      await page.waitForURL('**/games')
      await chat.waitFor({ state: 'detached' })
      ok('its button opens the page')
      await ctx.close()
    })(),
    (async () => {
      const { ctx, page, chat } = await start(414, 896, 'dark', '/')
      await page.locator(AI).click()
      await chat.getByLabel('Your question').fill('open games')
      await chat.getByLabel('Your question').press('Enter')
      await page.waitForURL('**/games', { timeout: 5000 })
      ok('"open games" goes there at once')
      await ctx.close()
    })(),
    (async () => {
      const { ctx, page, chat } = await start(375, 812, 'light', '/', { still: true })
      await page.locator(AI).click()
      await chat.waitFor()
      assert.ok(await page.evaluate(() => !document.querySelector('.ai-wave') && ['.ai-pal', '.ai-eyes', '.ai-starter'].every((s) => { const e = document.querySelector(s), c = getComputedStyle(e); return c.display === 'none' || c.animationName === 'none' })))
      ok('with "reduce motion" nothing moves')
      await ctx.close()
    })(),
  ])
} finally {
  await browser.close()
}
