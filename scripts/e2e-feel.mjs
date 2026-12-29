// The feel of the app: the page gives when it is pulled past its ends while the bars stand still, back goes one level up,
// and the phone's own back never lands on the page that was just left.
//   node scripts/e2e-feel.mjs [dist|url]
import { launch, openContext, signedIn } from './lib/look.mjs'

const ok = (c, what) => { if (!c) throw new Error(`FAILED: ${what}`); console.log(`ok  ${what}`) }
const browser = await launch()
try {
  const { ctx, base } = await openContext(browser, { target: process.argv[2] ?? 'dist', user: await signedIn(), width: 390, height: 844 })
  const page = await ctx.newPage()
  page.setDefaultTimeout(15000)
  const cdp = await ctx.newCDPSession(page)
  const touch = (type, y, x = 200) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] })
  const places = () => page.evaluate(() => {
    const top = (s) => document.querySelector(s)?.getBoundingClientRect().top
    return { bar: top('header.fixed'), nav: top('.app-bottom-nav'), page: top('main > div:last-child') }
  })
  async function pull(from, to) {
    await touch('touchStart', from)
    for (let i = 1; i <= 8; i++) await touch('touchMove', from + ((to - from) * i) / 8)
    await page.waitForTimeout(60)
    const held = await places()
    await touch('touchEnd')
    await page.waitForTimeout(700)
    return held
  }
  const at = async (path) => { await page.waitForFunction((p) => location.pathname === p, path); return true }

  await page.goto(`${base}/wallet`)
  await page.locator('.page-head').waitFor()
  await page.waitForTimeout(1200)
  await page.evaluate(() => scrollTo(0, 0))
  await page.waitForTimeout(200)
  let before = await places()
  let held = await pull(300, 520)
  ok(held.page - before.page > 25, `top: the page gives (${Math.round(held.page - before.page)} px)`)
  ok(held.bar === before.bar && held.nav === before.nav, 'top: the bars stand still')
  ok((await places()).page === before.page, 'top: it springs back')
  await page.evaluate(() => scrollTo(0, 99999))
  await page.waitForTimeout(500)
  before = await places()
  held = await pull(600, 380)
  ok(before.page - held.page > 25 && held.bar === before.bar && held.nav === before.nav, `bottom: the page gives (${Math.round(before.page - held.page)} px), the bars stand still`)
  ok(!(await page.evaluate(() => document.querySelector('main > div:last-child').style.transform)), 'no transform stays behind')

  // the glass of the bottom bar: under the finger, then on the nearest section, which opens
  await page.goto(`${base}/`)
  await page.locator('.app-bottom-nav').waitFor()
  await page.waitForTimeout(600)
  const nav = await page.locator('.app-bottom-nav').boundingBox()
  const mid = (i) => nav.x + (nav.width * (i + 0.5)) / 6, y = nav.y + nav.height / 2
  const glass = () => page.evaluate(() => { const b = document.querySelector('.nav-blob').getBoundingClientRect(); return b.x + b.width / 2 })
  await touch('touchStart', y, mid(0))
  for (let i = 1; i <= 10; i++) { await touch('touchMove', y, mid(0) + ((mid(2.6) - mid(0)) * i) / 10); await page.waitForTimeout(16) }
  await page.waitForTimeout(200)
  ok(Math.abs((await glass()) - mid(2.6)) < 3, 'the glass is under the finger, also between two sections')
  ok(new URL(page.url()).pathname === '/', 'nothing opens while the finger is down')
  if (process.env.OUT) await page.screenshot({ path: `${process.env.OUT}/glass.png`, clip: { x: 0, y: nav.y - 20, width: 390, height: nav.height + 30 } })
  await touch('touchEnd')
  ok(await at('/games'), 'letting go opens the nearest section')
  await page.waitForTimeout(700)
  ok(Math.abs((await glass()) - mid(3)) < 1, 'and the glass stands on it')
  await touch('touchStart', y, mid(5)); await touch('touchEnd')
  await page.waitForTimeout(500)
  await page.locator('.app-bottom-nav a[href="/messages"]').tap()
  ok(await at('/messages'), 'a tap after a swipe works')
  await page.waitForTimeout(600)
  ok(Math.abs((await glass()) - mid(1)) < 1, 'and the glass follows the tap')

  const back = () => page.locator('.page-back, main button[aria-label="Back"]').first().click()
  await page.goto(`${base}/`)
  await page.locator('.app-bottom-nav a[href="/events"]').click(); await at('/events')
  await page.evaluate(() => { history.pushState({ idx: history.state.idx + 1, key: 'x' }, '', '/settings/look'); dispatchEvent(new PopStateEvent('popstate', { state: history.state })) })
  await at('/settings/look'); await page.waitForTimeout(600)
  await back()
  ok(await at('/settings'), 'a topic goes to Settings, not to Events')
  await page.waitForTimeout(300)
  await page.goBack()
  ok(await at('/events'), "the phone's back does not return to the topic")
  await page.goto(`${base}/games/daily`)
  await page.locator('nav[aria-label="Section"] a[href="/games"]').click()
  ok(await at('/games'), 'Daily games goes up to Games')
  console.log('all good')
} finally {
  await browser.close()
}
