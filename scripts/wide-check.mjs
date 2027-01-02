// Looks at every page in a real browser, at every width, light and dark, and reports: sideways scroll, things past the edge,
// controls that lie over each other, cut text, big empty areas, and page errors. Signs in as the demo user.
//   node scripts/wide-check.mjs [dist | https://haatmilao.vercel.app]      dist = the build on this PC (npm run build first)
//   WIDTHS=375,414,1280,1440,1920  THEMES=light,dark  HL=bn (language)  OUT_DIR=<folder> saves a picture of each (slow: use it with PAGES)
//   CUTS=1 also text shortened with … and letters whose top or foot is cut off (for HL=bn: Bangla is longer and taller)
//   PAGES=/events,/games  only these ('things' = the pages of one event, game, job…)   AS=<demo email>   JOBS=4 windows at the same time   FULL=1 whole-page pictures
import { mkdirSync } from 'node:fs'
import { launch, openContext, signedIn } from './lib/look.mjs'

const list = (v, d) => (v ?? d).split(',').filter(Boolean)
const target = process.argv[2] ?? 'dist'
const widths = list(process.env.WIDTHS, '375,414,1280,1440,1920').map(Number)
const themes = list(process.env.THEMES, 'light,dark')
const out = process.env.OUT_DIR
if (out) mkdirSync(out, { recursive: true })
const user = await signedIn(process.env.AS)

// one of each page that belongs to a thing: the first one the demo user can see
const one = async (table, change = (q) => q) => (await change(user.db.from(table).select('id')).limit(1)).data?.[0]?.id
const event = (type) => one('tours', (q) => q.eq('event_type', type).order('created_at', { ascending: false }))
const [tour, party, study, other, direct, game, job, room, post, feed] = await Promise.all([
  ...['tour', 'party', 'study', 'other', 'direct'].map(event), one('hub_games', (q) => q.eq('status', 'approved')),
  one('listings', (q) => q.neq('kind', 'to_let')), one('listings', (q) => q.eq('kind', 'to_let')), one('posts'), one('feed_posts', (q) => q.eq('status', 'published')),
])
const things = [
  ...['chat', 'plan', 'checklist', 'costs', 'map', 'files', 'settings'].map((t) => tour && `/events/${tour}?tab=${t}`),
  ...[party, study, other].map((e) => e && `/events/${e}?tab=costs`), direct && `/messages/${direct}`,
  game && `/games/g/${game}`, job && `/opportunities/${job}`, room && `/to-let/${room}`, post && `/post/${post}`, feed && `/feed/${feed}`, `/u/${user.id}`,
].filter(Boolean)
const PAGES = [
  '/', '/nearby', '/new', '/route', '/wallet', '/people', '/me', '/settings', '/settings/profile', '/settings/personal', '/settings/sign-in', '/settings/cv', '/settings/notifications', '/settings/look', '/settings/permissions', '/settings/privacy', '/settings/blocked', '/settings/messages', '/settings/data', '/active', '/scan', '/opportunities', '/opportunities/new',
  '/to-let', '/history', '/spare', '/events', '/events/new', '/stay', '/tickets', '/games', '/games/new', '/games/mine', '/games/daily',
  '/games/relay-rush', '/games/spare-dash', '/games/twin-trails', '/notifications', '/messages', '/tag/haatmilao', '/join', '/about', '/terms', '/privacy', '/cookies', '/contact', '/no-such-page', ...things,
]
const pages = process.env.PAGES ? list(process.env.PAGES).flatMap((p) => (p === 'things' ? things : [p])) : PAGES

/** Runs inside the page. */
function look(cuts) {
  const W = document.documentElement.clientWidth
  const found = []
  const name = (e) => `${e.tagName.toLowerCase()} "${(e.getAttribute('aria-label') || e.innerText || e.className || '').toString().trim().replace(/\s+/g, ' ').slice(0, 32)}"`
  const wide = document.documentElement.scrollWidth - W
  if (wide > 1) found.push(`SIDEWAYS +${wide}px`)
  const style = (e) => getComputedStyle(e)
  const chain = (e) => { const c = []; for (let x = e; x && x !== document.body; x = x.parentElement) c.push(x); return c }
  const floats = (e) => chain(e).some((x) => ['fixed', 'sticky'].includes(style(x).position))
  const seen = (e) => { const r = e.getBoundingClientRect(); return r.width > 3 && r.height > 3 && e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && !e.closest('[inert],[aria-hidden=true],.maplibregl-map,.leaflet-container,.ai-launch') }
  // the part of an element that its scrolling or cutting parents let through
  const shown = (e) => {
    const r = e.getBoundingClientRect(); let b = { l: r.left, t: r.top, r: r.right, b: r.bottom }
    for (const p of chain(e).slice(1)) if (style(p).overflow !== 'visible') { const q = p.getBoundingClientRect(); b = { l: Math.max(b.l, q.left), t: Math.max(b.t, q.top), r: Math.min(b.r, q.right), b: Math.min(b.b, q.bottom) } }
    return b.r - b.l > 3 && b.b - b.t > 3 ? b : null
  }
  const controls = [...document.querySelectorAll('a[href],button,input:not([type=hidden]),select,textarea,[role=switch]')].filter(seen).map((e) => ({ e, b: shown(e), f: floats(e) })).filter((x) => x.b)
  // lies under a panel that is open over it: every corner belongs to something else, and not only to the other control
  const under = (p, q) => {
    const hits = [[p.b.l + 2, p.b.t + 2], [p.b.r - 2, p.b.t + 2], [p.b.l + 2, p.b.b - 2], [p.b.r - 2, p.b.b - 2]].filter(([x, y]) => x > 0 && y > 0 && x < W && y < innerHeight).map(([x, y]) => document.elementFromPoint(x, y))
    return hits.length > 0 && hits.every((h) => h && !p.e.contains(h) && !h.contains(p.e)) && hits.some((h) => !q.e.contains(h))
  }
  for (const { e, b } of controls) if (b.r > W + 1 || b.l < -1) found.push(`PAST EDGE ${name(e)} ${Math.round(b.l)}..${Math.round(b.r)}`)
  for (let i = 0; i < controls.length; i++) for (let j = i + 1; j < controls.length; j++) {
    const [p, q] = [controls[i], controls[j]]
    if (p.f !== q.f || p.e.contains(q.e) || q.e.contains(p.e)) continue
    const x = Math.min(p.b.r, q.b.r) - Math.max(p.b.l, q.b.l), y = Math.min(p.b.b, q.b.b) - Math.max(p.b.t, q.b.t)
    if (x > 4 && y > 4 && !under(p, q) && !under(q, p)) found.push(`OVERLAP ${name(p.e)} + ${name(q.e)} ${Math.round(x)}x${Math.round(y)}`)
  }
  // text that is cut without "…"
  for (const e of document.querySelectorAll('h1,h2,h3,p,span,a,button,label,dt,dd,li')) {
    if (!seen(e) || ![...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim())) continue
    const s = style(e)
    if (s.overflowX !== 'visible' && s.textOverflow !== 'ellipsis' && s.overflowX !== 'auto' && s.webkitLineClamp === 'none' && e.scrollWidth > e.clientWidth + 2 && e.clientWidth > 8) found.push(`CUT ${name(e)}`)
  }
  if (cuts) {
    const g = (window.__ink ??= document.createElement('canvas').getContext('2d'))
    for (const e of document.querySelectorAll('body *')) {
      const own = [...e.childNodes].filter((n) => n.nodeType === 3 && n.data.trim())
      if (!own.length || !seen(e) || e.closest('.sr-only')) continue
      const s = style(e), box = chain(e).find((x) => style(x).overflowY !== 'visible' || style(x).overflowX !== 'visible')
      for (const x of [e, e.parentElement]) {
        const c = style(x)
        if (c.textOverflow === 'ellipsis' && c.overflowX !== 'visible' && x.scrollWidth > x.clientWidth + 1) found.push(`SHORT ${name(x)}`)
        if (c.webkitLineClamp !== 'none' && x.scrollHeight > x.clientHeight + 3) found.push(`CLAMP ${name(x)}`)
      }
      if (!box || box.scrollHeight > box.clientHeight * 3) continue
      g.font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`
      const range = document.createRange(); range.selectNodeContents(own[0])
      const rects = [...range.getClientRects()], m = g.measureText(own[0].data.trim()), b = box.getBoundingClientRect()
      if (!rects.length) continue
      const base = (q) => q.top + (q.height - m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2 + m.fontBoundingBoxAscent
      const up = b.top - (base(rects[0]) - m.actualBoundingBoxAscent), down = base(rects.at(-1)) + m.actualBoundingBoxDescent - b.bottom
      if ((up > 0.8 && up < 12) || (down > 0.8 && down < 12)) found.push(`SLICED ${name(e)} top ${up.toFixed(1)} foot ${down.toFixed(1)}`)
    }
  }
  // empty areas on computers: how much of the page's width is used, and tall gaps between things
  if (W >= 1024) {
    const main = document.querySelector('main') ?? document.body
    const m = main.getBoundingClientRect()
    const things = [...main.querySelectorAll('*')].filter((e) => e.matches('.leaflet-container,.maplibregl-map') || (/^(a|button|input|img|video|svg|canvas|textarea|iframe|select)$/i.test(e.tagName) || [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim())) && !e.closest('svg *') && seen(e) && !floats(e)).map((e) => e.getBoundingClientRect())
    if (things.length && !main.querySelector('.chat-screen') && !['/no-such-page', '/join', '/stay'].includes(location.pathname)) { // short pages in the middle on purpose, and chats, which fill the screen
      const right = Math.max(...things.map((r) => r.right)), left = Math.min(...things.map((r) => r.left))
      if ((right - left) / m.width < 0.6) found.push(`NARROW content uses ${Math.round(((right - left) / m.width) * 100)}% of the width`)
      let end = m.top
      for (const r of things.sort((a, b) => a.top - b.top)) { if (r.top - end > 200) found.push(`GAP ${Math.round(r.top - end)}px at y=${Math.round(end + scrollY)}`); end = Math.max(end, r.bottom) }
    }
  }
  return [...new Set(found)]
}

const browser = await launch()
const report = new Map() // finding -> where
let checked = 0
const spent = { open: 0, look: 0, picture: 0 } // TIME=1 shows where the time goes
const timed = async (what, run) => { const from = performance.now(); try { return await run() } finally { spent[what] += performance.now() - from } }
/** One browser window that walks from page to page inside the app, like a person; it is opened once. */
async function walk(ctx, base, todo, sizes) {
  const page = await ctx.newPage()
  let path = ''
  const note = (what, where) => report.set(`${path}  ${what}`, [...(report.get(`${path}  ${what}`) ?? []), where])
  page.on('pageerror', (e) => note(`PAGE ERROR ${e.message.slice(0, 160)}`, sizes[0]))
  page.on('console', (m) => m.type() === 'error' && !/ERR_|status of 4/.test(m.text()) && note(`CONSOLE ${m.text().slice(0, 160)}`, sizes[0]))
  let open = false
  while (todo.length) {
    path = todo.shift()
    try {
      await page.setViewportSize({ width: sizes[0], height: 800 })
      await timed('open', async () => {
        if (open) await page.evaluate((to) => (history.pushState({}, '', to), dispatchEvent(new PopStateEvent('popstate', { state: {} })), scrollTo(0, 0)), path)
        else await page.goto(base + path, { waitUntil: 'domcontentloaded' })
        open = true
        await page.waitForTimeout(250)
        await page.waitForLoadState('networkidle', { timeout: 3000 }).catch(() => {})
        await page.waitForFunction(() => !document.querySelector('.skeleton'), null, { timeout: 5000 }).catch(() => {}) // still loading
        await page.waitForTimeout(500)
      })
      for (const theme of themes) {
        for (const width of sizes) {
          await page.setViewportSize({ width, height: 800 })
          // the theme without its animation: each look starts from a page at rest
          await page.evaluate((t) => (document.documentElement.dataset.theme = t), theme)
          await page.waitForTimeout(150)
          for (const f of await timed('look', () => page.evaluate(look, Boolean(process.env.CUTS)))) note(f, `${width}${theme[0]}`)
          checked++
          if (out) await timed('picture', () => page.screenshot({ path: `${out}/${path.slice(1).replace(/[0-9a-f]{8}-[0-9a-f-]{27}/, 'x').replace(/[^\w]+/g, '_') || 'home'}-${width}-${theme}.jpg`, type: 'jpeg', quality: 80, fullPage: Boolean(process.env.FULL) }))
        }
      }
    } catch (e) { note(`FAILED ${e.message.split('\n')[0]}`, sizes[0]) }
  }
  await page.close()
}
await Promise.all([widths.filter((w) => w < 768), widths.filter((w) => w >= 768)].filter((s) => s.length).map(async (sizes) => {
  const { ctx, base } = await openContext(browser, { target, user, width: sizes[0], lang: process.env.HL ?? 'en', reduce: true })
  const todo = [...pages]
  await Promise.all(Array.from({ length: Number(process.env.JOBS ?? 4) }, () => walk(ctx, base, todo, sizes)))
}))
await browser.close()
for (const [what, where] of [...report].sort()) console.log(`${what}   [${[...new Set(where)].join(' ')}]`)
console.log(`${checked} looks at ${pages.length} pages, ${report.size} findings`)
if (process.env.TIME) console.log(Object.entries(spent).map(([k, v]) => `${k} ${Math.round(v / 1000)}s`).join(', '), '(all pages added up)')
