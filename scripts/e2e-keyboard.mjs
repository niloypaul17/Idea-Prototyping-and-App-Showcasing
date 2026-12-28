// Every page with the keyboard only: Tab reaches everything that can be used, each stop can be seen, nothing holds the focus
// for ever; arrows move in tabs; Escape closes windows and gives the focus back.
//   node scripts/e2e-keyboard.mjs [dist|url]     W=1280 (or 390)   PAGES=/,/events
import assert from 'node:assert/strict'
import { launch, openContext, signedIn } from './lib/look.mjs'

const user = await signedIn(), browser = await launch(), bad = []
const { ctx, base } = await openContext(browser, { target: process.argv[2] ?? 'dist', user, width: +(process.env.W ?? 1280), height: 800 })
const page = await ctx.newPage()
page.setDefaultTimeout(8000)
const PAGES = (process.env.PAGES ?? '/,/nearby,/new,/events,/events/new?type=party,/opportunities,/opportunities/new?kind=tuition,/games,/games/daily,/messages,/notifications,/people,/me,/wallet,/settings,/settings/notifications,/settings/look,/history,/stay,/tickets,/contact').split(',')
const at = () => page.evaluate(() => {
  const e = document.activeElement
  if (!e || e === document.body) return null
  e.dataset.stop = '1'
  const s = getComputedStyle(e), r = e.getBoundingClientRect()
  const ring = (x) => { const c = getComputedStyle(x); return (c.outlineStyle !== 'none' && parseFloat(c.outlineWidth) > 0) || c.boxShadow.includes('0px 0px 0px') }
  // a field may show it with its border, or its frame does
  const shown = ring(e) || e.matches('input,select,textarea') || [e.parentElement, e.parentElement?.parentElement].some((x) => x && x.matches(':focus-within') && ring(x))
  return { name: `${e.tagName.toLowerCase()} "${(e.getAttribute('aria-label') || e.innerText || e.id || '').trim().slice(0, 30)}"`, shown, size: r.width * r.height, frame: e.tagName === 'IFRAME' || s.opacity === '0' }
})
for (const p of PAGES) {
  await page.goto(base + p)
  await page.locator('h1, h2').first().waitFor()
  await page.waitForTimeout(700)
  let stops = 0, blind = new Set()
  for (; stops < 160; stops++) {
    await page.keyboard.press('Tab')
    const x = await at()
    if (!x) break
    if (!x.shown && !x.frame) blind.add(x.name)
  }
  const left = await page.evaluate(() => [...document.querySelectorAll('a[href],button,input:not([type=hidden]),select,textarea')].filter((e) => !e.disabled && !e.dataset.stop && e.tabIndex >= 0 && e.type !== 'radio' && e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && !e.closest('[inert]') && e.getBoundingClientRect().width > 3).map((e) => `${e.tagName.toLowerCase()} "${(e.getAttribute('aria-label') || e.innerText || '').trim().slice(0, 30)}"`))
  if (blind.size) bad.push(`${p}: no focus ring on ${[...blind].slice(0, 5).join(', ')}`)
  if (left.length && stops < 160) bad.push(`${p}: Tab never reaches ${left.slice(0, 5).join(', ')}`)
}
console.log(bad.join('\n') || `✔ ${PAGES.length} pages: Tab reaches everything, and it can be seen`)

// skip link, arrows, windows
await page.goto(base + '/')
await page.getByRole('radio', { name: 'Public' }).waitFor()
await page.keyboard.press('Tab')
assert.equal(await page.evaluate(() => document.activeElement.className), 'skip-link')
await page.keyboard.press('Enter')
assert.equal(await page.evaluate(() => document.activeElement.id), 'main')
await page.getByRole('radio', { name: 'Public' }).focus()
await page.keyboard.press('ArrowLeft')
assert.equal(await page.getByRole('radio', { name: 'Following' }).getAttribute('aria-checked'), 'true')
const write = page.getByRole('button', { name: "What's on your mind?" })
await write.focus()
await page.keyboard.press('Enter')
await page.locator('[role=dialog]').waitFor()
await page.waitForTimeout(400)
const inside = () => page.evaluate(() => Boolean(document.activeElement.closest('[role=dialog]')))
assert.ok(await inside(), 'the focus moves into the window')
for (let i = 0; i < 40; i++) { await page.keyboard.press('Tab'); assert.ok(await inside(), `Tab ${i} left the window`) }
await page.keyboard.press('Escape')
await page.locator('[role=dialog]').waitFor({ state: 'detached' })
await page.waitForTimeout(400)
assert.ok(await write.evaluate((e) => e === document.activeElement), 'the focus is back')
console.log('✔ skip link, arrows, a window keeps the focus and gives it back')
await browser.close()
process.exitCode = bad.length ? 1 : 0
