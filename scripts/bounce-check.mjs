// How smooth the bounce at the top of Home is on a slow phone (the processor 6 times slower): while a finger pulls, and while the
// page springs back. "own layer": the browser moves the spring without the page's help, so it cannot stutter.
//   node scripts/bounce-check.mjs [dist|url]
import { launch, openContext, signedIn } from './lib/look.mjs'
const browser = await launch()
try {
  const { ctx, base } = await openContext(browser, { target: process.argv[2] ?? 'dist', user: await signedIn(), width: 390, height: 844 })
  const page = await ctx.newPage(), cdp = await ctx.newCDPSession(page), events = []
  const touch = (type, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: 200, y }] })
  await page.goto(`${base}/`)
  await page.locator('article').first().waitFor()
  await page.waitForTimeout(2500)
  await cdp.send('Performance.enable')
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 })
  const metrics = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((x) => [x.name, x.value]))
  cdp.on('Tracing.dataCollected', (e) => events.push(...e.value))
  await cdp.send('Tracing.start', { categories: 'blink.animations,devtools.timeline,disabled-by-default-devtools.timeline', transferMode: 'ReportEvents' })
  const m0 = await metrics()
  await page.evaluate(() => { window.t = []; const f = (x) => { window.t.push(x); requestAnimationFrame(f) }; requestAnimationFrame(f) })
  // under a third of the way: enough to bounce, not enough to load again
  await touch('touchStart', 560)
  for (let i = 1; i <= 40; i++) { await touch('touchMove', 560 + 100 * Math.sin((i / 40) * Math.PI * 0.5)); await page.waitForTimeout(12) }
  const cut = await page.evaluate(() => window.t.length)
  await touch('touchEnd')
  await page.waitForTimeout(800)
  const m1 = await metrics(), t = await page.evaluate(() => window.t)
  const done = new Promise((ok) => cdp.once('Tracing.tracingComplete', ok))
  await cdp.send('Tracing.end'); await done
  const gaps = (l) => { const g = l.slice(1).map((x, i) => x - l[i]).sort((a, b) => a - b); return { middle: Math.round(g[g.length >> 1]), worst: Math.round(g.at(-1)) } }
  const sum = (name) => Math.round(events.filter((e) => e.name === name && e.dur).reduce((n, e) => n + e.dur, 0) / 1000)
  const spring = events.filter((e) => e.name === 'Animation' && e.args?.data?.compositeFailed !== undefined).map((e) => e.args.data)
  console.log({ pull: gaps(t.slice(0, cut)), spring: gaps(t.slice(cut)), taskPerFrame: Math.round(((m1.TaskDuration - m0.TaskDuration) * 1000) / t.length), paint: sum('Paint'), layers: sum('Layerize'), style: sum('UpdateLayoutTree'), springOnOwnLayer: !spring.some((s) => s.compositeFailed), failed: Object.entries(Object.groupBy(spring, (s) => (s.compositeFailed ? `no (${s.compositeFailed})` : 'yes'))).map(([k, v]) => `${k}: ${v.length}`) })
} finally {
  await browser.close()
}
