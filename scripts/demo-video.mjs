// Records the demo video (under 2 minutes) of the real app on a phone screen, as an MP4 with music.
// Mitu asks for help in Banglish, the AI writes the request, Rafi (walking that way) accepts, they chat,
// and the QR handshake releases the credit. Then every other part of the app: credits, My way with
// Route Twins, relays and Your week, Spare minutes, Quick scan, the map, opportunities, tours, games,
// the AI helper, profile and dark mode. Nothing is faked: every step uses the live back end.
//
// The app runs at 390 x 844 CSS px (a real phone, inside the 375-414 px range), sharp at 2x: 780 x 1688.
// The video is 1080 x 1920 (9:16, upright phone video): the phone screen in the middle, the short
// caption below it, so no caption covers the design. The music is made in code (scripts/lib/music.mjs).
// Each screen is checked for sideways scrolling while it is recorded.
//
// Run: node scripts/demo-video.mjs [base url | dist] [output folder]
// Needs ffmpeg (free, open source). On Windows: winget install Gyan.FFmpeg
// Output: <output folder>/Haatmilao-demo.mp4
import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { spawnSync } from 'node:child_process'
import { chromium } from 'playwright-core'
import { loadEnv, demoUser, must } from './lib/env.mjs'
import { DIST_BASE, serveDist } from './lib/dist.mjs'
import { makeMusic } from './lib/music.mjs'

const fromDist = process.argv[2] === 'dist'
const base = fromDist ? DIST_BASE : (process.argv[2] ?? 'https://haatmilao.vercel.app')
const outDir = process.argv[3] ?? 'demo-video'
mkdirSync(outDir, { recursive: true })
const work = join(tmpdir(), `haatmilao-video-${Date.now()}`)
mkdirSync(join(work, 'f'), { recursive: true })
const env = loadEnv()
const wait = (ms) => new Promise((r) => setTimeout(r, ms))

// ---- ffmpeg: FFMPEG env, the winget install, or on PATH ----
function findFfmpeg() {
  if (process.env.FFMPEG) return process.env.FFMPEG
  const pk = join(process.env.LOCALAPPDATA ?? '', 'Microsoft', 'WinGet', 'Packages')
  if (existsSync(pk))
    for (const d of readdirSync(pk).filter((d) => d.startsWith('Gyan.FFmpeg')))
      for (const v of readdirSync(join(pk, d))) {
        const exe = join(pk, d, v, 'bin', 'ffmpeg.exe')
        if (existsSync(exe)) return exe
      }
  return 'ffmpeg'
}
const FFMPEG = findFfmpeg()
if (spawnSync(FFMPEG, ['-version']).status !== 0)
  throw new Error('ffmpeg not found. Install it free: winget install Gyan.FFmpeg')

// ---- layout of the 1080 x 1920 video ----
const W = 1080
const H = 1920
const SCREEN = { x: 150, y: 56, w: 780, h: 1688, r: 52 }
const BEZEL = 14
const CAPTION_TOP = SCREEN.y + SCREEN.h + BEZEL // the band under the phone
const CAPTION_H = H - CAPTION_TOP

const chrome = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
]
const browser = await chromium.launch({
  executablePath: chrome.find((p) => existsSync(p)) ?? chrome[0],
})
const library = { latitude: 23.82205, longitude: 90.42752 } // AIUB library
const phone = {
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
}

// background and the phone frame (drawn once, as pictures)
{
  const p = await browser.newPage({ viewport: { width: W, height: H } })
  const shadow = `position:absolute;left:${SCREEN.x - BEZEL}px;top:${SCREEN.y - BEZEL}px;width:${SCREEN.w + 2 * BEZEL}px;height:${SCREEN.h + 2 * BEZEL}px;border-radius:${SCREEN.r + BEZEL}px`
  await p.setContent(`<body style="margin:0;width:${W}px;height:${H}px;background:radial-gradient(120% 80% at 50% 35%,#24231f,#121211);position:relative;overflow:hidden">
    <div style="${shadow};box-shadow:0 40px 90px rgba(0,0,0,.55),0 8px 24px rgba(0,0,0,.35)"></div></body>`)
  await p.screenshot({ path: join(work, 'bg.png') })
  // the frame: a dark bezel around the screen with rounded corners; the screen area stays see-through
  await p.setContent(`<body style="margin:0;width:${W}px;height:${H}px;background:transparent">
    <div style="position:absolute;left:${SCREEN.x}px;top:${SCREEN.y}px;width:${SCREEN.w}px;height:${SCREEN.h}px;border-radius:${SCREEN.r}px;
      box-shadow:0 0 0 ${BEZEL}px #0c0c0b,0 0 0 ${BEZEL + 2}px #3a3934"></div></body>`)
  await p.screenshot({ path: join(work, 'frame.png'), omitBackground: true })
  await p.close()
}
copyFileSync('C:/Windows/Fonts/seguisb.ttf', join(work, 'font.ttf'))

// ---- recording: sharp screenshots of Mitu's phone, as fast as the browser gives them ----
let t0 = 0
const frames = []
const captions = []
const problems = []
async function startCapture(page) {
  const cdp = await page.context().newCDPSession(page)
  t0 = Date.now()
  let on = true
  const loop = (async () => {
    while (on) {
      const t = (Date.now() - t0) / 1000
      try {
        const { data } = await cdp.send('Page.captureScreenshot', {
          format: 'jpeg',
          quality: 90,
          optimizeForSpeed: true,
        })
        const file = `f/${String(frames.length + 1).padStart(5, '0')}.jpg`
        writeFileSync(join(work, file), Buffer.from(data, 'base64'))
        frames.push({ file, t })
      } catch {
        await wait(25) // mid-navigation: the last picture stays on screen
      }
    }
  })()
  return async () => {
    on = false
    await loop
    return (Date.now() - t0) / 1000
  }
}

// Waiting is cut out of the video, as an editor would: keep the first moment of the wait (the spinner),
// skip the rest, and go on just before the result appears. Captions and music follow the cut.
const cuts = []
const now = () => (Date.now() - t0) / 1000
// (tail: how much to keep just before the result; 0 cuts right up to it, for a blank loading moment)
async function shortWait(promise, keep = 1.2, tail = 0.4) {
  const a = now()
  const out = await promise
  const b = now()
  if (b - a > keep + tail + (tail ? 0.4 : 0)) cuts.push([a + keep, b - tail])
  return out
}
// overlapping cuts are joined first, so no time is taken out twice
function mergeCuts() {
  const sorted = cuts.sort((x, y) => x[0] - y[0])
  const out = []
  for (const [a, b] of sorted) {
    const last = out.at(-1)
    if (last && a <= last[1]) last[1] = Math.max(last[1], b)
    else out.push([a, b])
  }
  cuts.splice(0, cuts.length, ...out)
}
const toVideo = (t) => t - cuts.reduce((sum, [a, b]) => sum + Math.max(0, Math.min(t, b) - a), 0)
const inCut = (t) => cuts.some(([a, b]) => t > a && t < b)

// caption under the phone (kept in a list; drawn when the video is made)
function caption(text) {
  captions.push({ t: (Date.now() - t0) / 1000, text })
}

const LOGO = `<svg width="84" height="84" viewBox="0 0 256 256"><rect width="256" height="256" rx="56" fill="#0f7a4d"/><g fill="#fff" transform="translate(128 128) scale(0.94) translate(-128 -128)"><path d="M28 160V72A40 40 0 0 1 68 32H156A16 16 0 0 1 156 64H68A8 8 0 0 0 60 72V160A16 16 0 0 1 28 160Z"/><path d="M228 96V184A40 40 0 0 1 188 224H100A16 16 0 0 1 100 192H188A8 8 0 0 0 196 184V96A16 16 0 0 1 228 96Z"/><path d="M114 104H142A10 10 0 0 1 152 114V142A10 10 0 0 1 142 152H114A10 10 0 0 1 104 142V114A10 10 0 0 1 114 104Z"/></g></svg>`

// title and end cards, shown on the phone screen (our own fixed text, not user input)
async function card(page, html) {
  await page.evaluate(
    ([html, logo]) => {
      const old = document.getElementById('demo-card')
      if (!html) {
        if (old) {
          old.style.opacity = '0'
          setTimeout(() => old.remove(), 450)
        }
        return
      }
      old?.remove()
      const el = document.createElement('div')
      el.id = 'demo-card'
      el.style.cssText =
        'position:fixed;inset:0;z-index:100000;display:grid;place-content:center;justify-items:center;gap:14px;padding:32px;' +
        'text-align:center;background:#f7f6f3;color:#1b1a17;font:400 16px/1.5 system-ui,sans-serif;transition:opacity .45s'
      el.innerHTML = logo + html
      document.body.appendChild(el)
    },
    [html, LOGO],
  )
}

// Rafi's screen, small, in a corner of Mitu's phone (only during the handshake)
async function inset(page, png) {
  await page.evaluate((src) => {
    document.getElementById('demo-inset')?.remove()
    if (!src) return
    const el = document.createElement('figure')
    el.id = 'demo-inset'
    el.style.cssText =
      'position:fixed;right:10px;bottom:96px;z-index:99998;margin:0;width:168px;padding:7px;border-radius:16px;' +
      'background:#1b1a17;box-shadow:0 10px 30px rgba(0,0,0,.25)'
    const label = document.createElement('figcaption')
    label.textContent = "Rafi's phone"
    label.style.cssText = 'color:#fff;font:500 11px/1.3 system-ui,sans-serif;margin:0 0 5px 3px'
    const img = document.createElement('img')
    img.src = src
    img.style.cssText = 'display:block;width:100%;border-radius:10px'
    el.append(label, img)
    document.body.appendChild(el)
  }, png)
}

// move inside the app without reloading the page (like tapping a link)
async function go(page, path) {
  await page.evaluate((p) => {
    window.scrollTo(0, 0)
    history.pushState(null, '', p)
    window.dispatchEvent(new PopStateEvent('popstate', { state: null }))
  }, path)
  await page.waitForFunction((p) => location.pathname === p, path)
  await page.waitForLoadState('networkidle', { timeout: 6000 }).catch(() => {})
}

// tap a tab in the bottom bar
async function tab(page, label) {
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: label }).click()
  await page.waitForLoadState('networkidle', { timeout: 6000 }).catch(() => {})
}

// scroll so an element sits just under the page header
async function scrollTo(page, locator, offset = 96) {
  await locator.evaluate(
    (el, off) =>
      window.scrollTo({
        top: el.getBoundingClientRect().top + window.scrollY - off,
        behavior: 'smooth',
      }),
    offset,
  )
}

// the judges' rule: no sideways scrolling at phone width
async function checkWidth(page, where) {
  const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  if (over > 1) problems.push(`${where}: page is ${over}px wider than the screen`)
}

async function signIn(page, who, slow) {
  await page
    .getByRole('button', { name: 'I understand' })
    .click({ timeout: 3000 })
    .catch(() => {})
  await page.getByRole('button', { name: /with email/ }).click()
  await page
    .locator('input[type=email]')
    .pressSequentially(`${who}.demo@haatmilao.test`, { delay: slow ? 22 : 0 })
  await page.fill('input[type=password]', env.DEMO_PASSWORD)
  await page.click('button[type=submit]')
  await page.waitForURL(`${base}/`)
}

// ---- before recording: accounts and credits ----
const rafiApi = await demoUser(env, { email: 'rafi.demo@haatmilao.test', name: 'Rafi Hasan' })
const mitu = await demoUser(env, { email: 'mitu.demo@haatmilao.test', name: 'Mitu Rahman' })

// Mitu needs credits to ask. If she has fewer than 2, she first earns them the honest way, before the
// recording: Rafi asks for a small help, Mitu accepts, and Rafi confirms her QR handshake (real server calls).
{
  const circle = must(await rafiApi.client.rpc('join_circle', { p_code: 'AIUB26' }), 'circle')
  for (let i = 0; i < 3; i++) {
    const have = must(await mitu.client.rpc('my_credits'), 'Mitu credits')
    if (have >= 2 || must(await rafiApi.client.rpc('my_credits'), 'Rafi credits') < 1) break
    const id = must(
      await rafiApi.client.rpc('create_post', {
        p_circle: circle,
        p_type: 'ask',
        p_category: 'study',
        p_title: 'Check one loop in my C++ code',
        p_body: 'One for loop gives the wrong total. 15 minutes at the library.',
        p_tags: ['c++'],
        p_urgency: 'normal',
        p_credits: 1,
        p_minutes: 15,
        p_place_label: 'AIUB library',
        p_lat: library.latitude,
        p_lng: library.longitude,
        p_ai_drafted: false,
        p_study_hint: null,
      }),
      'Rafi asks',
    )
    must(await mitu.client.rpc('accept_post', { p_post: id, p_via: 'nearby' }), 'Mitu accepts')
    const code = must(
      await mitu.client.rpc('start_handshake', { p_post: id }),
      'Mitu shows her code',
    )
    must(
      await rafiApi.client.rpc('confirm_handshake', { p_post: id, p_code: code }),
      'Rafi confirms',
    )
  }
  console.log(
    'Mitu has',
    must(await mitu.client.rpc('my_credits'), 'credits'),
    'credits before the recording',
  )
}

// A fresh tour for the Tours part: Mitu plans a weekend trip and Rafi joins. A new one every run, because
// the chat key lives on a phone and each recording is a new phone (the last run's demo tour is removed).
{
  const title = 'Sylhet tea gardens weekend'
  const { error: gone } = await mitu.client
    .from('tours')
    .delete()
    .eq('title', title)
    .eq('created_by', mitu.id)
  if (gone) console.log('the last demo tour was not removed:', gone.message)
  {
    const start = new Date(Date.now() + 5 * 86400e3).toISOString().slice(0, 10)
    const end = new Date(Date.now() + 7 * 86400e3).toISOString().slice(0, 10)
    const id = must(
      await mitu.client.rpc('create_tour', {
        p_title: title,
        p_destination: 'Sylhet',
        p_start: start,
        p_end: end,
        p_meet_label: 'Kuril flyover bus stop',
        p_meet_lat: 23.8193,
        p_meet_lng: 90.4214,
        p_meet_at: new Date(`${start}T06:30:00+06:00`).toISOString(),
      }),
      'tour',
    )
    must(
      await mitu.client.rpc('set_tour_destination', {
        p_tour: id,
        p_name: 'Sylhet',
        p_lat: 24.8949,
        p_lng: 91.8687,
      }),
      'tour place',
    )
    const { data: t } = await mitu.client.from('tours').select('invite_code').eq('id', id).single()
    must(await rafiApi.client.rpc('join_tour', { p_code: t.invite_code }), 'Rafi joins the tour')
    for (const text of ['Bus tickets for both', 'Power bank', 'Rain jackets'])
      await mitu.client.from('tour_items').insert({ tour_id: id, kind: 'check', text })
  }
}

// Is the AI helper answering right now? (Gemini can be overloaded for a while.) If not, that part is left
// out of the video rather than showing a "busy" note; record again later to include it.
const aiUp = await mitu.client.functions
  .invoke('ai-assistant', { body: { text: 'Ami ki taka diye help kinte pari?', history: [] } })
  .then(({ data, error }) => !error && typeof data?.reply === 'string')
  .catch(() => false)
console.log(aiUp ? 'AI helper is answering' : 'AI helper is busy now: that part is skipped')

// The server functions (AI writer and others) answer only the real app's address. The local build runs at
// https://app.local, so when recording it, its function calls are passed on as if from the real address.
async function allowFunctions(context) {
  if (!fromDist) return
  await context.route('**/functions/v1/**', async (route) => {
    const headers = { ...route.request().headers(), origin: 'https://haatmilao.vercel.app' }
    try {
      const res = await route.fetch({ headers })
      await route.fulfill({
        response: res,
        headers: { ...res.headers(), 'access-control-allow-origin': DIST_BASE },
      })
    } catch {
      // the phone was closed while this was still loading: nothing to answer
    }
  })
}

async function phoneFor(id) {
  const c = await browser.newContext({
    ...phone,
    geolocation: library,
    permissions: ['geolocation'],
  })
  // the "Allow access" sheet was answered before on this phone
  await c.addInitScript((id) => localStorage.setItem(`hm-permissions-asked:${id}`, '1'), id)
  if (fromDist) await serveDist(c)
  await allowFunctions(c)
  return c
}

// Rafi's own phone (not recorded)
const rafiCtx = await phoneFor(rafiApi.id)
const rafiPage = await rafiCtx.newPage()
await rafiPage.goto(`${base}/login`)
await signIn(rafiPage, 'rafi', false)

// Mitu's phone (recorded)
const ctx = await phoneFor(mitu.id)
const page = await ctx.newPage()
let postId = ''
await page.goto(`${base}/welcome`)
await page.waitForLoadState('networkidle').catch(() => {})
await card(
  page,
  `<p style="margin:0;font:600 32px/1.15 system-ui,sans-serif;letter-spacing:-.01em">Haatmilao</p>
  <p style="margin:0;max-width:26ch;color:#4a4740">Help from people who are already on your way</p>
  <p style="margin:8px 0 0;font-size:13px;color:#7a766d">Every help starts with a handshake</p>`,
)
await wait(300)
const stop = await startCapture(page)
let seconds = 0

try {
  // 1. Title, then the welcome page
  await wait(3200)
  await card(page, '')
  caption('A help network for students and neighbours in Dhaka, paid in time credits, never money')
  await wait(3000)
  await checkWidth(page, 'welcome')

  // 2. Sign in
  caption('Sign in with email or Google')
  await go(page, '/login')
  await signIn(page, 'mitu', true)
  await page.waitForLoadState('networkidle', { timeout: 6000 }).catch(() => {})
  caption('Home: your streak, credits and every feature one tap away')
  await wait(2600)
  await checkWidth(page, 'home')
  await page.mouse.wheel(0, 520)
  await wait(2000)

  // 3. Ask in your own words; the AI writes the request
  await tab(page, 'Ask')
  caption('Mitu asks in Banglish, the way she talks')
  const box = page.getByPlaceholder('charger ta hall e rekhe aschi, keu library te ante parbe?')
  await box.click()
  await box.pressSequentially(
    'recursion bujhtesi na, kal assignment. library te asi, 15 min help lagbe',
    { delay: 20 },
  )
  await wait(300)
  caption('The AI turns it into a clear request, and she checks it before posting')
  await page.getByRole('button', { name: 'Write the request' }).click()
  await shortWait(page.getByText('Check your request').waitFor({ timeout: 40000 }), 1.6)
  await scrollTo(page, page.getByText('Check your request'), 80)
  await wait(2800)
  await checkWidth(page, 'ask')
  const postBtn = page.getByRole('button', { name: /^Post to / })
  await scrollTo(page, postBtn, 520)
  await wait(1500)
  await postBtn.click()
  await page.waitForURL(/\/post\//, { timeout: 20000 })
  postId = page.url().split('/post/')[1].split(/[?#]/)[0]
  caption('Posted. Credits are held only when someone accepts, and her exact spot stays hidden')
  await wait(2800)
  await checkWidth(page, 'request')

  // 4. Rafi, whose daily walk passes the library, accepts
  caption('Rafi walks past the library every day, so he is matched first. He accepts')
  await rafiPage.goto(`${base}/post/${postId}`)
  await rafiPage.getByRole('button', { name: 'I can help' }).click()
  await shortWait(page.getByText('Is helping you').waitFor({ timeout: 20000 }), 1.0)
  await scrollTo(page, page.getByText('Is helping you'), 140)
  await wait(2800)

  // 5. Chat
  caption('They chat inside the request')
  await rafiApi.client
    .from('messages')
    .insert({ post_id: postId, body: 'On my way, 5 minutes. Which table?' })
  const msg = page.getByPlaceholder('Message')
  await scrollTo(page, msg, 520)
  await page.getByText('On my way, 5 minutes').waitFor({ timeout: 15000 })
  await wait(900)
  await msg.click()
  await msg.pressSequentially('2nd floor, near the window', { delay: 30 })
  await page.getByRole('button', { name: 'Send', exact: true }).click()
  await wait(2000)

  // 6. QR handshake: Rafi shows his code, Mitu confirms it
  caption('They meet. Rafi shows his QR code and Mitu confirms it: proof the help happened')
  await rafiPage.reload()
  await rafiPage.getByRole('button', { name: 'Show my code' }).click()
  const qrCard = rafiPage
    .locator('div')
    .filter({ has: rafiPage.getByText('QR handshake', { exact: true }) })
    .last()
  await rafiPage.getByText('Valid for 10 minutes').waitFor()
  await wait(400)
  const shot = await qrCard.screenshot()
  const code =
    (await qrCard.innerText()).match(/\b\d{6}\b/)?.[0] ??
    (await qrCard.innerText()).replace(/\D/g, '').slice(0, 6)
  await scrollTo(page, page.getByText('QR handshake', { exact: true }), 120)
  await wait(500)
  await inset(page, `data:image/png;base64,${shot.toString('base64')}`)
  await wait(2200)
  caption('Mitu scans it, or types the 6 digits under the code')
  const codeBox = page.getByLabel('Handshake code')
  await codeBox.pressSequentially(code, { delay: 110 })
  await wait(400)
  await page.getByRole('button', { name: 'Confirm', exact: true }).click()
  await page
    .getByText(/Done with a QR handshake/)
    .waitFor({ timeout: 15000 })
    .catch(() => {})
  await inset(page, '')
  caption('Done. The credit goes to Rafi. One hour of help is worth the same for everyone')
  await scrollTo(page, page.getByText(/Done with a QR handshake/), 120)
  await wait(3000)

  // 7. Credits
  await go(page, '/wallet')
  caption('Every credit is in a ledger: held, released, earned. Streaks give bonus credits')
  await wait(3200)
  await checkWidth(page, 'credits')

  // 8. My way: on-the-way matching, Route Twins, relays and Your week
  await tab(page, 'My way')
  caption('My way: save your daily trip and get asks along it. Route Twins share the same trip')
  await wait(3200)
  await checkWidth(page, 'my way')
  const relays = page.getByText('Relays for you')
  if (await relays.count()) {
    caption(
      'Relay chains: a parcel goes hand to hand, one leg each, with people already travelling',
    )
    await scrollTo(page, relays.first(), 110)
    await wait(2800)
  }
  caption('Your week: distance walked, by rickshaw or bus, and the CO2 saved next to a car')
  await scrollTo(page, page.locator('#way-week'), 110)
  await wait(3000)

  // 9. Spare minutes and Quick scan
  await go(page, '/spare')
  caption('Spare minutes: got ten free minutes? See quick asks you can finish in that time')
  await wait(2800)
  await checkWidth(page, 'spare minutes')
  await go(page, '/scan')
  caption('Quick scan: help or get help right where you are standing')
  await wait(2600)
  await checkWidth(page, 'quick scan')

  // 10. Map
  await tab(page, 'Nearby')
  caption('Nearby: every request on the map. Urgent ones, like blood, come first')
  await wait(3200)
  await checkWidth(page, 'nearby')

  // 11. Opportunities, tours, games
  await go(page, '/opportunities')
  caption('Opportunities: jobs, internships and rooms, free to post')
  await wait(2600)
  await checkWidth(page, 'opportunities')
  await go(page, '/tours')
  caption('Tours with friends: plan a trip together and invite them with a code')
  await wait(2200)
  await checkWidth(page, 'tours')
  const trip = page.getByText('Sylhet tea gardens weekend').first()
  if (await trip.count()) {
    // the tour screen's code loads the first time (a blank moment): cut out
    await shortWait(
      (async () => {
        await trip.click()
        // the chat's message box is on screen (unlocked or still waiting for the key)
        await page
          .locator('[placeholder="Message"], [placeholder^="Waiting for the chat key"]')
          .first()
          .waitFor({ timeout: 10000 })
      })(),
      0,
      0,
    )
    caption('Inside a tour: encrypted chat, calls, a shared map, costs and tickets')
    // Mitu's phone makes the chat key the first time the tour is opened
    const say = page.getByPlaceholder('Message', { exact: true })
    await shortWait(say.waitFor({ timeout: 15000 }), 0.3)
    await wait(600)
    await say.click()
    await say.pressSequentially('Bus leaves Kuril at 6:30. See you there', { delay: 28 })
    await page.getByRole('button', { name: 'Send', exact: true }).click()
    await wait(2400)
    await checkWidth(page, 'tour')
  }
  await go(page, '/games')
  await shortWait(
    page
      .getByText(/Today.s games/)
      .first()
      .waitFor({ timeout: 15000 }),
    0.3,
  )
  caption('Daily games about the app ideas, with one streak for games and helping')
  await wait(2600)
  await checkWidth(page, 'games')

  // 12. The AI helper (only when it is answering)
  if (aiUp) {
    const aiStart = now()
    await go(page, '/')
    // the visible launcher (the laptop sidebar has a hidden one too)
    await page.locator('button[aria-label="Open Haatmilao AI"]:visible').first().click()
    await page.getByLabel('Your question').waitFor({ timeout: 8000 })
    caption(
      'Haatmilao AI answers in Bangla, English or Banglish, reads aloud and opens the right screen',
    )
    const ask = page.getByLabel('Your question')
    const busy = page.getByText(/busy right now/)
    await ask.click()
    await ask.pressSequentially('Ami ki taka diye help kinte pari?', { delay: 30 })
    await page.getByRole('button', { name: 'Send', exact: true }).last().click()
    // a real answer has a "Read aloud" button; a busy AI shows a short note instead
    const answered = await shortWait(
      Promise.race([
        page
          .getByLabel('Read aloud')
          .first()
          .waitFor({ timeout: 45000 })
          .then(() => true),
        busy
          .first()
          .waitFor({ timeout: 45000 })
          .then(() => false),
      ]).catch(() => false),
      1.4,
    )
    if (answered) {
      await wait(2600)
      // when the answer is about a screen, the app opens it; then the panel is opened again so the
      // answer can be read next to that screen (the conversation stays)
      if (new URL(page.url()).pathname !== '/') {
        await wait(1000)
        await page.locator('button[aria-label="Open Haatmilao AI"]:visible').first().click()
        await wait(4000)
      } else await wait(1600)
    }
    await page.keyboard.press('Escape')
    await wait(500)
    if (!answered) {
      // no "busy" note in the video: this whole part is cut out
      cuts.push([aiStart, now()])
      problems.push(
        'the AI helper did not answer (Gemini busy), so that part was cut: record again later to include it',
      )
    }
  } else
    problems.push(
      'the AI helper part was left out (the AI was busy): record again later to include it',
    )

  // 13. Profile and dark mode
  await tab(page, 'Profile')
  caption('Profile: helps given, badges and a photo. Everything is rated after each help')
  await wait(2800)
  await checkWidth(page, 'profile')
  await go(page, '/settings')
  const look = page.getByRole('radiogroup', { name: 'Appearance' })
  await scrollTo(page, look, 260)
  caption('Light or dark, with clear glass in both')
  await wait(1200)
  await look.getByRole('radio', { name: 'Dark' }).click()
  await wait(1600)
  await checkWidth(page, 'settings')
  await tab(page, 'Home')
  await page.evaluate(() => window.scrollTo(0, 0))
  await wait(2400)
  await checkWidth(page, 'home, dark')

  // 14. End
  caption('')
  await card(
    page,
    `<p style="margin:0;font:600 30px/1.15 system-ui,sans-serif">Haatmilao</p>
    <p style="margin:0;max-width:28ch;color:#4a4740">Relay chains, Spare minutes, Route Twins, on-the-way help and the QR handshake</p>
    <p style="margin:6px 0 0;font:500 16px/1.4 system-ui,sans-serif;color:#0f7a4d">haatmilao.vercel.app</p>
    <p style="margin:0;font-size:13px;color:#7a766d">Free and mobile-first. Installs on Android and iPhone.</p>`,
  )
  await wait(4500)
} finally {
  seconds = await stop()
  await ctx.close()
  await rafiCtx.close()
  await browser.close()
  console.log(
    `recorded ${seconds.toFixed(1)} s, ${frames.length} pictures (${(frames.length / seconds).toFixed(1)} a second)`,
  )
  console.log('post used in the video:', postId || '(none)')
}

// ---- make the MP4 ----
// take the cut waits out: drop their pictures and move everything after them earlier
const recorded = seconds
mergeCuts()
const kept = frames.filter((f) => !inCut(f.t)).map((f) => ({ ...f, t: toVideo(f.t) }))
frames.length = 0
frames.push(...kept)
for (const c of captions) c.t = toVideo(c.t)
seconds = toVideo(recorded)
console.log(
  `cut ${(recorded - seconds).toFixed(1)} s of waiting; the video is ${seconds.toFixed(1)} s`,
)
// the pictures, each shown until the next one was taken (real speed)
const list = ['ffconcat version 1.0']
frames.forEach((f, i) => {
  const next = i + 1 < frames.length ? frames[i + 1].t : seconds
  list.push(`file '${f.file}'`, `duration ${Math.max(0.001, next - f.t).toFixed(4)}`)
})
list.push(`file '${frames.at(-1).file}'`)
writeFileSync(join(work, 'frames.txt'), list.join('\n'))

// captions: each one from its time until the next, fading in and out; at most two short lines
function wrap(text, max = 50) {
  const lines = ['']
  for (const word of text.split(' ')) {
    const cur = lines.at(-1)
    if (cur && (cur + ' ' + word).length > max) lines.push(word)
    else lines[lines.length - 1] = cur ? `${cur} ${word}` : word
  }
  return lines.join('\n')
}
const draw = []
captions.forEach((c, i) => {
  if (!c.text) return
  const a = c.t
  const b = i + 1 < captions.length ? captions[i + 1].t : seconds
  writeFileSync(join(work, `c${i}.txt`), wrap(c.text))
  const alpha = `if(lt(t,${a.toFixed(2)}+0.25),(t-${a.toFixed(2)})/0.25,if(gt(t,${b.toFixed(2)}-0.25),(${b.toFixed(2)}-t)/0.25,1))`
  draw.push(
    `drawtext=fontfile=font.ttf:textfile=c${i}.txt:fontsize=33:fontcolor=0xF2F0EB:line_spacing=10:text_align=C:` +
      `x=(w-text_w)/2:y=${CAPTION_TOP}+(${CAPTION_H}-text_h)/2:enable='between(t,${a.toFixed(2)},${b.toFixed(2)})':alpha='${alpha}'`,
  )
})
const filter = [
  `[0:v]fps=30,scale=${SCREEN.w}:${SCREEN.h}:flags=lanczos[screen]`,
  `[1:v][screen]overlay=${SCREEN.x}:${SCREEN.y}:shortest=1[a]`,
  `[a][2:v]overlay=0:0:shortest=1[b]`,
  `[b]${draw.length ? draw.join(',') + ',' : ''}format=yuv420p[v]`,
  `[3:a]loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000[m]`,
].join(';\n')
writeFileSync(join(work, 'filter.txt'), filter)
writeFileSync(join(work, 'music.wav'), makeMusic(seconds))

const mp4 = join(outDir, 'Haatmilao-demo.mp4')
const ff = spawnSync(
  FFMPEG,
  [
    '-hide_banner',
    '-loglevel',
    'error',
    '-y',
    '-f',
    'concat',
    '-safe',
    '0',
    '-i',
    'frames.txt',
    '-loop',
    '1',
    '-framerate',
    '30',
    '-i',
    'bg.png',
    '-loop',
    '1',
    '-framerate',
    '30',
    '-i',
    'frame.png',
    '-i',
    'music.wav',
    '-/filter_complex',
    'filter.txt', // (ffmpeg 7+: read the filter from the file)
    '-map',
    '[v]',
    '-map',
    '[m]',
    '-t',
    seconds.toFixed(2),
    '-c:v',
    'libx264',
    '-preset',
    'slow',
    '-crf',
    '18',
    '-profile:v',
    'high',
    '-r',
    '30',
    '-c:a',
    'aac',
    '-b:a',
    '192k',
    '-movflags',
    '+faststart',
    resolve(mp4),
  ],
  { cwd: work, stdio: 'inherit' },
)
if (ff.status !== 0) throw new Error(`ffmpeg failed; the pictures are kept in ${work}`)
rmSync(work, { recursive: true, force: true })
console.log(`video: ${mp4} (${seconds.toFixed(1)} s, 1080 x 1920, H.264 + AAC)`)
if (seconds > 120 || seconds < 40)
  console.log(`WARNING: ${seconds.toFixed(1)} s is outside 40 s to 2 min`)
console.log(
  problems.length
    ? `PROBLEMS:\n${problems.join('\n')}`
    : 'no sideways scrolling on any screen, every step worked',
)
