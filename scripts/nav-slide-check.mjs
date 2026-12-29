// How smooth the glass of the bottom bar is on a slow phone (the processor 6 times slower): the longest time between two frames
// while a finger slides, how far the glass is behind the finger, and how soon it sets off after letting go.
//   node scripts/nav-slide-check.mjs [dist|url]
import { launch, openContext, signedIn } from './lib/look.mjs'
const browser = await launch()
try {
  const { ctx, base } = await openContext(browser, { target: process.argv[2] ?? 'dist', user: await signedIn(), width: 390, height: 844 })
  const page = await ctx.newPage(), cdp = await ctx.newCDPSession(page)
  const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] })
  await page.goto(`${base}/`)
  await page.locator('.app-bottom-nav').waitFor()
  await page.waitForTimeout(2500)
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 })
  const b = await page.locator('.app-bottom-nav').boundingBox(), y = b.y + b.height / 2, mid = (i) => b.x + (b.width * (i + 0.5)) / 6
  await page.evaluate(() => {
    window.log = []; window.finger = null
    const el = document.querySelector('.nav-blob')
    addEventListener('pointermove', (e) => (window.finger = e.clientX), true)
    addEventListener('pointerup', () => (window.up = performance.now()), true)
    const tick = (t) => { const r = el.getBoundingClientRect(); window.log.push([t, r.x + r.width / 2, window.finger]); requestAnimationFrame(tick) }
    requestAnimationFrame(tick)
  })
  await touch('touchStart', mid(0), y)
  for (let i = 1; i <= 50; i++) { await touch('touchMove', mid(0) + ((mid(4) - mid(0)) * i) / 50, y); await page.waitForTimeout(12) }
  const cut = await page.evaluate(() => window.log.length)
  await touch('touchEnd')
  await page.waitForTimeout(1500)
  console.log(await page.evaluate((cut) => {
    const slide = window.log.slice(0, cut).filter((x) => x[2] !== null), gaps = slide.slice(1).map((x, i) => x[0] - slide[i][0]).sort((a, b) => a - b)
    const behind = slide.map((x) => Math.abs(x[1] - x[2])).sort((a, b) => a - b), after = window.log.slice(cut), start = after[0]?.[1]
    const off = after.find((x) => Math.abs(x[1] - start) > 1)
    return { frames: slide.length, longestFrame: Math.round(gaps.at(-1)), middleFrame: Math.round(gaps[gaps.length >> 1]), behindMiddle: Math.round(behind[behind.length >> 1]), behindMost: Math.round(behind.at(-1)), setsOffAfter: off && Math.round(off[0] - window.up), path: location.pathname }
  }, cut))
} finally {
  await browser.close()
}
