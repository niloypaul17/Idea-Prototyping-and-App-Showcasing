// The top of Home on phones: the pictures change by themselves, with a swipe and with the dots, and every part opens.
//   node scripts/e2e-home-stage.mjs [dist|url]     ONLY=fold|open|looks for one part (two can run side by side), OUT=<folder> saves pictures
import { launch, openContext, signedIn } from './lib/look.mjs'

const target = process.argv[2] ?? 'dist', { OUT, ONLY = 'fold open looks' } = process.env
const ok = (c, what) => { if (!c) throw new Error(`FAILED: ${what}`); console.log(`ok  ${what}`) }
const browser = await launch()
const user = await signedIn()
const weather = (ctx) => ctx.route('**/api/weather**', (r) => {
  const at = (h) => new Date(Math.floor(Date.now() / 3.6e6) * 3.6e6 + h * 3.6e6).toISOString()
  asked.push(new URL(r.request().url()).search)
  return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ hours: [0, 1, 2].map((h) => ({ at: at(h), c: 24 + h, sky: 'partlycloudy_day' })) }) })
})
const asked = []
async function open(o = {}) {
  const { ctx, base } = await openContext(browser, { target, user, width: 390, height: 844, ...o })
  if (o.noPlace) await ctx.clearPermissions()
  if (target === 'dist' || o.noPlace) await weather(ctx)
  const page = await ctx.newPage()
  page.setDefaultTimeout(20000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => m.type() === 'error' && /Content Security|Refused/.test(m.text()) && errors.push(m.text()))
  await page.goto(`${base}/`)
  await page.locator(o.width >= 768 ? '.home-head' : '.home-stage').waitFor()
  await page.waitForTimeout(1500)
  return { ctx, page, errors, base }
}
const which = (p) => p.locator('.stage-panel').getAttribute('data-at')
// the words belong to the board: they lie inside its drawing and do not touch each other
const seated = (p) => p.evaluate(() => {
  const r = (q) => document.querySelector(q).getBoundingClientRect(), b = r('.stage-art svg'), n = r('.stage-name'), o = r('.stage-open')
  return o.left > b.left + 12 && o.right < b.right - 40 && o.bottom < b.bottom - 12 && n.top > b.top + 20 && n.bottom <= o.top && n.right < b.right - 50
})
const touches = async (ctx, page) => {
  const cdp = await ctx.newCDPSession(page)
  return (type, x, y = 230) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] })
}
const swipe = async (page, touch, from, to, hold = 0) => {
  await touch('touchStart', from)
  for (let i = 1; i <= 10; i++) { await touch('touchMove', from + ((to - from) * i) / 10); await page.waitForTimeout(25) }
  await page.waitForTimeout(hold)
}
try {
  if (ONLY.includes('fold')) {
    const { ctx, page, errors } = await open()
    const touch = await touches(ctx, page)
    ok((await which(page)) === 'help', 'it starts with Help')
    ok(await page.$eval('.home-stage canvas', (c) => c.getContext('2d').getImageData(c.width / 2, c.height - 9, 1, 1).data[3] === 255), 'the picture is drawn')
    ok(/°/.test(await page.locator('.stage-temp').innerText()), `the temperature is there: ${(await page.locator('.stage-temp').innerText()).replace(/\s+/g, ' ')}`)
    if (target === 'dist') ok(asked.every((q) => /^\?lat=\d+(\.\d)?&lng=\d+(\.\d)?$/.test(q)), `only a rough place is asked for: ${asked[0]}`)
    if (OUT) await page.screenshot({ path: `${OUT}/stage-help.png` })
    await page.waitForFunction(() => document.querySelector('.stage-panel').dataset.at === 'games', null, { timeout: 7000 })
    ok(true, 'after a while the next picture comes by itself')
    await page.waitForTimeout(900)
    await swipe(page, touch, 320, 130, 200)
    if (OUT) await page.screenshot({ path: `${OUT}/stage-fold.png` })
    await touch('touchEnd'); await page.waitForTimeout(1100)
    ok((await which(page)) === 'events', 'a swipe to the left brings the next one')
    await swipe(page, touch, 100, 320); await touch('touchEnd'); await page.waitForTimeout(1100)
    ok((await which(page)) === 'games', 'a swipe to the right the one before')
    await swipe(page, touch, 300, 240, 400); await touch('touchEnd'); await page.waitForTimeout(900)
    ok((await which(page)) === 'games' && new URL(page.url()).pathname === '/', 'a short pull goes back, and opens nothing')
    ok(await page.$eval('.stage-head p', (e) => getComputedStyle(e).opacity === '1'), 'and the words are there again')
    const icons = page.locator('.stage-row button')
    const names = ['help', 'games', 'events', 'jobs', 'tolet', 'ai', 'points']
    for (const i of [6, 0, 1, 2, 3, 4, 5]) {
      await icons.nth(i).tap(); await page.waitForTimeout(1900)
      ok(await seated(page), `${names[i]}: name and button lie on the panel`)
      ok((await which(page)) === names[i], `dot ${names[i]}`)
      if (OUT) await page.screenshot({ path: `${OUT}/stage-${names[i]}.png`, clip: { x: 0, y: 0, width: 390, height: 400 } })
    }
    await icons.nth(0).tap(); await page.waitForTimeout(250); await icons.nth(2).tap(); await page.waitForTimeout(2600)
    ok((await which(page)) === 'events', 'a dot tapped during a fold is not lost')
    await icons.nth(3).tap(); await page.waitForTimeout(200); await swipe(page, touch, 300, 200); await touch('touchEnd')
    await page.waitForFunction(() => document.querySelector('.stage-panel').dataset.at !== 'jobs', null, { timeout: 11000 }).catch(() => undefined)
    ok((await which(page)) === 'tolet', 'after a swipe during a fold it still goes on by itself')
    ok(await page.locator('.stage-row button').count() === 7, 'seven dots, no pause button')
    // the feed slides over the top, which stays and blurs
    await page.evaluate(() => scrollTo(0, 180)); await page.waitForTimeout(400)
    const under = await page.evaluate(() => ({ top: document.querySelector('.home-stage').getBoundingClientRect().top, sheet: document.querySelector('.home-sheet').getBoundingClientRect().top, blur: document.querySelector('.stage-all').style.filter, hit: Boolean(document.elementFromPoint(195, 300).closest('.home-sheet')) }))
    ok(under.top === 0 && under.sheet < 200 && /blur\([1-9]/.test(under.blur) && under.hit, `the top stays and blurs, the feed slides over it (${under.blur})`)
    if (OUT) await page.screenshot({ path: `${OUT}/stage-under.png` })
    await page.evaluate(() => scrollTo(0, 900)); await page.waitForTimeout(400)
    ok(await page.evaluate(() => document.querySelector('.stage-all').style.filter === '' && !document.elementFromPoint(195, 90).closest('.home-stage')), 'far down it is covered and costs nothing')
    await page.evaluate(() => scrollTo(0, 0)); await page.waitForTimeout(400)
    ok(await page.evaluate(() => document.querySelector('.stage-all').style.filter === ''), 'back at the top it is sharp')
    // pulling the page down on the picture still loads the feed again
    await touch('touchStart', 200, 200)
    for (let i = 1; i <= 10; i++) { await touch('touchMove', 200, 200 + i * 22); await page.waitForTimeout(16) }
    ok(await page.$eval('.pull', (e) => Number(e.style.opacity) > 0), 'pull to refresh works on the picture')
    if (OUT) await page.screenshot({ path: `${OUT}/stage-pull.png` })
    await touch('touchEnd'); await page.waitForTimeout(1200)
    ok(!errors.length, `no errors ${errors.join(' | ')}`)
    await ctx.close()
  }
  if (ONLY.includes('open')) {
    const { ctx, page, errors, base } = await open()
    const icons = page.locator('.stage-row button')
    const to = ['/nearby', '/games', '/events', '/opportunities', '/to-let', null, '/wallet']
    for (const [i, path] of to.entries()) {
      // chosen by hand it stays 7 seconds; Help is there at the start, so another one goes first
      if (!i) { await icons.nth(1).tap(); await page.waitForTimeout(1200) }
      await icons.nth(i).tap(); await page.waitForTimeout(1200)
      ok((await page.locator('.stage-row [aria-pressed=true]').getAttribute('aria-label')) === (await icons.nth(i).getAttribute('aria-label')), 'its dot is the big one')
      await page.locator('.stage-panel').tap()
      if (!path) { await page.locator('.ai-panel, [role="dialog"]').first().waitFor(); ok(true, 'AI opens its window') ; await page.goto(`${base}/`) }
      else { await page.waitForFunction((p) => location.pathname === p, path); ok(true, `Open goes to ${path}`); await page.goto(`${base}/`) }
      await page.locator('.home-stage').waitFor(); await page.waitForTimeout(700)
    }
    ok(!errors.length, `no errors ${errors.join(' | ')}`)
    await ctx.close()
  }
  if (ONLY.includes('looks')) {
    for (const o of [{ width: 320 }, { width: 375, theme: 'dark' }, { width: 414, lang: 'bn' }, { width: 375, lang: 'bn', theme: 'dark' }, { width: 700 }]) {
      const { ctx, page } = await open(o)
      const over = await page.evaluate(() => ({ wide: document.documentElement.scrollWidth - innerWidth, head: document.querySelector('.stage-head').getBoundingClientRect().bottom, line: Math.abs(document.querySelector('.stage-head h1').getBoundingClientRect().bottom - document.querySelector('.stage-temp b').getBoundingClientRect().bottom), panel: document.querySelector('.stage-panel').getBoundingClientRect().top }))
      ok(over.line <= 2, `greeting and degrees are on one line (${over.line.toFixed(1)} px apart)`)
      ok(over.wide <= 0 && over.head <= over.panel + 8, `${JSON.stringify(o)}: nothing sticks out or overlaps (${Math.round(over.panel - over.head)} px)`)
      if (OUT) await page.screenshot({ path: `${OUT}/stage-${Object.values(o).join('-')}.png` })
      await ctx.close()
    }
    {
      const { ctx, page } = await open({ noPlace: true })
      ok(await page.locator('button.stage-temp').count() === 1, 'without permission: the temperature of the city, and a tap asks')
      await ctx.close()
    }
    {
      const { ctx, page } = await open({ reduce: true })
      await page.waitForTimeout(8500)
      ok((await which(page)) === 'help' && (await page.locator('.stage-row button').count()) === 7, 'less motion: nothing changes by itself')
      await page.locator('.stage-row button').nth(2).tap(); await page.waitForTimeout(600)
      ok((await which(page)) === 'events', 'and a dot still works')
      await ctx.close()
    }
    {
      const { ctx, page } = await open({ width: 1280 })
      ok((await page.locator('.home-stage').count()) === 0, 'computers keep the wave')
      await ctx.close()
    }
  }
  console.log('all good')
} finally {
  await browser.close()
}
