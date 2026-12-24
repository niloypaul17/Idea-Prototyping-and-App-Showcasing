// Browser check of how Haatmilao AI opens: node scripts/e2e-ai-panel.mjs [dist|url] [folder for pictures]
// The light starts at the pressed button and closes its ring; the chat is a bottom sheet on phones and stands on the
// right on computers; Esc and a press outside close it; with "reduce motion" nothing runs; frames per second on a
// phone slowed down 4 times. No question is sent, so it uses none of the free AI limit.
import assert from 'node:assert/strict'
import { launch, signedIn, openContext } from './lib/look.mjs'

const [target = 'dist', out] = process.argv.slice(2)
const user = await signedIn()
const browser = await launch()
const ok = (what) => console.log('✔', what)
try {
  for (const [width, height, theme] of [[375, 812, 'light'], [414, 896, 'dark'], [1280, 800, 'dark'], [1440, 900, 'light'], [1920, 1080, 'light']]) {
    const { ctx, base } = await openContext(browser, { target, user, width, height, theme })
    const page = await ctx.newPage()
    const phone = width < 1024
    await page.goto(base + (phone ? '/' : '/games'))
    const button = page.locator('[aria-label="Open Haatmilao AI"]:visible')
    await button.waitFor()
    await page.waitForTimeout(1500) // the page itself has settled
    const from = await button.boundingBox()
    if (phone) await (await ctx.newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: 4 })
    // the same count before the press: what the page behind costs on its own
    const before = await page.evaluate(() => new Promise((done) => { const t = []; requestAnimationFrame(function tick(x) { t.push(x); if (x - t[0] < 900) requestAnimationFrame(tick); else done(t.length) }) }))
    const run = page.evaluate(() => new Promise((done) => {
      const times = []
      addEventListener('hm-open-assistant', () => requestAnimationFrame(function tick(t) {
        times.push(t)
        if (t - times[0] < 900) requestAnimationFrame(tick)
        else done(times.slice(1).map((x, i) => x - times[i]))
      }))
    }))
    await button.click()
    const chat = page.getByRole('dialog', { name: 'Haatmilao AI' })
    await chat.waitFor()
    const start = await page.evaluate(() => { const b = document.querySelector('.ai-edge-lines i'); return { cls: b.className, left: parseFloat(b.style.left) } })
    const gaps = (await run).sort((a, b) => a - b)
    const near = phone ? 'ai-edge-top' : 'ai-edge-bottom'
    assert.equal(start.cls, near)
    assert.ok(Math.abs((start.left / 100) * width - (from.x + from.width / 2)) < 2 || start.left === 0)
    await page.waitForFunction(() => !document.querySelector('.is-running'))
    const ring = await page.evaluate(() => [...document.querySelectorAll('.ai-edge-lines i')].reduce((n, b) => { const r = b.getBoundingClientRect(); return n + Math.max(r.width, r.height) }, 0))
    assert.ok(Math.abs(ring - 2 * (width + height)) < 6, `the ring is ${ring} px long`)
    const box = await page.locator('.ai-panel').boundingBox()
    if (phone) assert.ok(box.x === 0 && Math.abs(box.y + box.height - height) < 1 && box.height < height * 0.8)
    else assert.ok(box.width === 400 && Math.abs(box.x + box.width - (width - 14)) < 1)
    const typing = await page.evaluate(() => document.activeElement?.tagName)
    assert.equal(typing, phone ? 'DIV' : 'INPUT')
    if (!phone) await page.getByRole('button', { name: 'How do I upload a game?' }).waitFor()
    const mid = gaps[Math.floor(gaps.length / 2)]
    console.log(`  ${width}px ${theme}: ${gaps.length} frames (${before} before the press), middle ${mid.toFixed(1)} ms, slowest ${gaps.at(-1).toFixed(0)} ms`)
    if (out) await page.screenshot({ path: `${out}/ai-${width}-${theme}.jpg`, type: 'jpeg' })
    if (phone) await page.mouse.click(width / 2, 40)
    else await page.keyboard.press('Escape')
    await chat.waitFor({ state: 'detached' })
    ok(`${width} px: starts at the button, closes the ring, the chat is in its place and closes`)
    await ctx.close()
  }
  const { ctx, base } = await openContext(browser, { target, user, width: 375, height: 812 })
  const page = await ctx.newPage()
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto(base + '/')
  await page.locator('[aria-label="Open Haatmilao AI"]:visible').click()
  await page.locator('.ai-edge-lines i').first().waitFor({ state: 'attached' })
  assert.ok(await page.evaluate(() => [...document.querySelectorAll('.ai-edge-lines i')].every((b) => getComputedStyle(b).animationName === 'none')))
  ok('with "reduce motion" the light fades in without running')
} finally {
  await browser.close()
}
