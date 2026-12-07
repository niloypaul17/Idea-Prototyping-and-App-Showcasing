// Records the demo video (about 1.5 to 2 minutes) of the real app on a phone-sized screen.
// Mitu asks for help in Banglish, the AI writes the request, Rafi (walking that way) accepts, they chat,
// and the QR handshake releases the credits. Then: credits, My way with Your week, the map, tours, games.
// Rafi acts from his own signed-in session; his screen is shown in a corner for the handshake.
// Short captions on screen explain each step. Nothing is faked: every step is the live back end.
//
// Run: node scripts/demo-video.mjs [base url | dist] [output folder]
//   (needs the free Playwright video encoder once: npx playwright-core install ffmpeg)
// Output: <output folder>/Haatmilao-demo.webm   (plays in Chrome, VLC, Google Drive and YouTube)
import { existsSync, mkdirSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { spawn } from 'node:child_process'
import { chromium } from 'playwright-core'
import { loadEnv, demoUser, must } from './lib/env.mjs'
import { DIST_BASE, serveDist } from './lib/dist.mjs'

const fromDist = process.argv[2] === 'dist'
const base = fromDist ? DIST_BASE : (process.argv[2] ?? 'https://haatmilao.vercel.app')
const outDir = process.argv[3] ?? 'demo-video'
mkdirSync(outDir, { recursive: true })
const env = loadEnv()
const chrome = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe']
const browser = await chromium.launch({ executablePath: chrome.find((p) => existsSync(p)) ?? chrome[0] })
const library = { latitude: 23.82205, longitude: 90.42752 } // AIUB library
const phone = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }
const wait = (ms) => new Promise((r) => setTimeout(r, ms))

// ---- recording at full phone sharpness (780 x 1688) ----
// Playwright's own recorder only keeps the CSS size (390 x 844). Instead the browser sends a picture of
// every change (Chrome screencast), and Playwright's free encoder turns them into a 25 frames/s WebM.
// Frames are written by the clock, so the video plays at real speed.
const pwDir = join(process.env.LOCALAPPDATA ?? '', 'ms-playwright')
const ffDir = existsSync(pwDir) ? readdirSync(pwDir).find((d) => d.startsWith('ffmpeg')) : undefined
if (!ffDir) throw new Error('Video encoder missing. Run once: npx playwright-core install ffmpeg')
const FFMPEG = join(pwDir, ffDir, 'ffmpeg-win64.exe')

async function record(page, file) {
  const cdp = await page.context().newCDPSession(page)
  const ff = spawn(FFMPEG, [
    '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-r', '25', '-i', 'pipe:0',
    '-y', '-an', '-c:v', 'libvpx-vp9', '-crf', '24', '-b:v', '0', '-deadline', 'realtime', '-cpu-used', '8',
    '-row-mt', '1', '-threads', '8', '-pix_fmt', 'yuv420p', file,
  ])
  // (this small encoder has VP9 only; realtime mode keeps up with 25 frames a second)
  const closed = new Promise((r) => ff.on('close', r))
  ff.stderr.on('data', (d) => process.stderr.write(d))
  ff.stdin.on('error', (e) => console.error('encoder stopped:', e.message))
  let last = null
  cdp.on('Page.screencastFrame', ({ data, sessionId }) => {
    last = Buffer.from(data, 'base64')
    cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {})
  })
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: 780, maxHeight: 1688 })
  const start = Date.now()
  let written = 0
  const timer = setInterval(() => {
    const due = Math.floor(((Date.now() - start) / 1000) * 25)
    while (last && written < due) {
      ff.stdin.write(last)
      written++
    }
  }, 20)
  return async () => {
    clearInterval(timer)
    await cdp.send('Page.stopScreencast').catch(() => {})
    ff.stdin.end()
    await closed
    return written / 25
  }
}

// ---- on-screen captions and cards (added to the page, above the app) ----
async function caption(page, text) {
  await page.evaluate((text) => {
    let el = document.getElementById('demo-caption')
    if (!el) {
      el = document.createElement('div')
      el.id = 'demo-caption'
      el.style.cssText =
        'position:fixed;left:12px;right:12px;top:max(12px,env(safe-area-inset-top));z-index:99999;padding:12px 14px;' +
        'border-radius:14px;background:rgba(27,26,23,.92);color:#fff;font:500 15px/1.4 system-ui,sans-serif;' +
        'box-shadow:0 6px 20px rgba(0,0,0,.18);transition:opacity .25s;pointer-events:none'
      document.body.appendChild(el)
    }
    el.style.opacity = text ? '1' : '0'
    if (text) el.textContent = text
  }, text)
}

const LOGO = `<svg width="84" height="84" viewBox="0 0 256 256"><rect width="256" height="256" rx="56" fill="#0f7a4d"/><g fill="#fff" transform="translate(128 128) scale(0.94) translate(-128 -128)"><path d="M28 160V72A40 40 0 0 1 68 32H156A16 16 0 0 1 156 64H68A8 8 0 0 0 60 72V160A16 16 0 0 1 28 160Z"/><path d="M228 96V184A40 40 0 0 1 188 224H100A16 16 0 0 1 100 192H188A8 8 0 0 0 196 184V96A16 16 0 0 1 228 96Z"/><path d="M114 104H142A10 10 0 0 1 152 114V142A10 10 0 0 1 142 152H114A10 10 0 0 1 104 142V114A10 10 0 0 1 114 104Z"/></g></svg>`

async function card(page, html) {
  await page.evaluate(
    ([html, logo]) => {
      document.getElementById('demo-card')?.remove()
      if (!html) return
      const el = document.createElement('div')
      el.id = 'demo-card'
      el.style.cssText =
        'position:fixed;inset:0;z-index:100000;display:grid;place-content:center;justify-items:center;gap:14px;' +
        'padding:32px;text-align:center;background:#f7f6f3;color:#1b1a17;font:400 16px/1.5 system-ui,sans-serif'
      el.innerHTML = logo + html
      document.body.appendChild(el)
    },
    [html, LOGO],
  )
}

// Rafi's screen, small, in the bottom corner of Mitu's phone
async function inset(page, png, label) {
  await page.evaluate(
    ([src, label]) => {
      document.getElementById('demo-inset')?.remove()
      if (!src) return
      const el = document.createElement('figure')
      el.id = 'demo-inset'
      el.style.cssText =
        'position:fixed;right:12px;bottom:104px;z-index:99998;margin:0;width:200px;padding:8px;border-radius:16px;' +
        'background:#1b1a17;box-shadow:0 10px 30px rgba(0,0,0,.25)'
      el.innerHTML = `<figcaption style="color:#fff;font:500 12px/1.3 system-ui,sans-serif;margin:0 0 6px 4px">${label}</figcaption><img src="${src}" style="display:block;width:100%;border-radius:10px">`
      document.body.appendChild(el)
    },
    [png, label],
  )
}

async function signIn(page, who) {
  await page.goto(`${base}/login`)
  await page.getByRole('button', { name: 'I understand' }).click({ timeout: 4000 }).catch(() => {})
  await page.getByRole('button', { name: /with email/ }).click()
  await page.locator('input[type=email]').pressSequentially(`${who}.demo@haatmilao.test`, { delay: 25 })
  await page.fill('input[type=password]', env.DEMO_PASSWORD)
  await page.click('button[type=submit]')
  await page.waitForURL(`${base}/`)
  // the "Allow access" sheet was answered before; the browser already has the location permission
  await page.evaluate(() => {
    for (const k of Object.keys(localStorage))
      if (k.startsWith('sb-')) {
        const id = JSON.parse(localStorage.getItem(k) ?? '{}')?.user?.id
        if (id) localStorage.setItem(`hm-permissions-asked:${id}`, '1')
      }
  })
}

const rafiApi = await demoUser(env, { email: 'rafi.demo@haatmilao.test', name: 'Rafi Hasan' })

// Mitu needs credits to ask. If she has fewer than 2, she first earns them the honest way, before the
// recording: Rafi asks for a small help, Mitu accepts, and Rafi confirms her QR handshake (real server calls).
{
  const mitu = await demoUser(env, { email: 'mitu.demo@haatmilao.test', name: 'Mitu Rahman' })
  const circle = must(await rafiApi.client.rpc('join_circle', { p_code: 'AIUB26' }), 'circle')
  for (let i = 0; i < 3; i++) {
    const have = must(await mitu.client.rpc('my_credits'), 'Mitu credits')
    if (have >= 2 || must(await rafiApi.client.rpc('my_credits'), 'Rafi credits') < 1) break
    const id = must(
      await rafiApi.client.rpc('create_post', {
        p_circle: circle, p_type: 'ask', p_category: 'study', p_title: 'Check one loop in my C++ code',
        p_body: 'One for loop gives the wrong total. 15 minutes at the library.', p_tags: ['c++'],
        p_urgency: 'normal', p_credits: 1, p_minutes: 15, p_place_label: 'AIUB library',
        p_lat: library.latitude, p_lng: library.longitude, p_ai_drafted: false, p_study_hint: null,
      }),
      'Rafi asks',
    )
    must(await mitu.client.rpc('accept_post', { p_post: id, p_via: 'nearby' }), 'Mitu accepts')
    const code = must(await mitu.client.rpc('start_handshake', { p_post: id }), 'Mitu shows her code')
    must(await rafiApi.client.rpc('confirm_handshake', { p_post: id, p_code: code }), 'Rafi confirms')
  }
  console.log('Mitu has', must(await mitu.client.rpc('my_credits'), 'credits'), 'credits before the recording')
}

// The server functions (AI writer and others) answer only the real app's address. The local build runs at
// https://app.local, so when recording it, its function calls are passed on as if from the real address.
async function allowFunctions(context) {
  if (!fromDist) return
  await context.route('**/functions/v1/**', async (route) => {
    const headers = { ...route.request().headers(), origin: 'https://haatmilao.vercel.app' }
    const res = await route.fetch({ headers })
    await route.fulfill({ response: res, headers: { ...res.headers(), 'access-control-allow-origin': DIST_BASE } })
  })
}

// Rafi's own phone (not recorded)
const rafiCtx = await browser.newContext({ ...phone, geolocation: library, permissions: ['geolocation'] })
if (fromDist) await serveDist(rafiCtx)
await allowFunctions(rafiCtx)
const rafiPage = await rafiCtx.newPage()
await signIn(rafiPage, 'rafi')

// Mitu's phone (recorded)
const ctx = await browser.newContext({
  ...phone,
  geolocation: library,
  permissions: ['geolocation'],
})
if (fromDist) await serveDist(ctx)
await allowFunctions(ctx)
const page = await ctx.newPage()
let postId = ''
const final = join(outDir, 'Haatmilao-demo.webm')
await page.goto(`${base}/welcome`) // first paint before the recording starts
const stop = await record(page, final)

try {
  // 1. Title
  await page.goto(`${base}/welcome`)
  await card(page, `<p style="margin:0;font:600 32px/1.15 system-ui,sans-serif;letter-spacing:-.01em">Haatmilao</p>
    <p style="margin:0;max-width:26ch;color:#4a4740">Help from people who are already on your way</p>
    <p style="margin:8px 0 0;font-size:13px;color:#7a766d">Every help starts with a handshake</p>`)
  await wait(3800)
  await card(page, '')
  await caption(page, 'A help network for students and neighbours in Dhaka. Paid in time credits, never money.')
  await wait(4200)

  // 2. Sign in
  await caption(page, '')
  await signIn(page, 'mitu')
  await page.goto(`${base}/`)
  await page.waitForTimeout(1500)
  await caption(page, 'Home: requests near you, your streak, and quick actions.')
  await wait(3500)
  await page.mouse.wheel(0, 500)
  await wait(2200)

  // 3. Ask in your own words; the AI writes the request
  await page.goto(`${base}/new`)
  await page.waitForTimeout(1200)
  await caption(page, 'Mitu asks in Banglish, the way she talks.')
  const box = page.getByPlaceholder('charger ta hall e rekhe aschi, keu library te ante parbe?')
  await box.click()
  await box.pressSequentially('recursion bujhtesi na, kal assignment. library te asi, 15 min help lagbe', { delay: 28 })
  await wait(600)
  await caption(page, 'The AI turns it into a clear request. She checks it before posting.')
  await page.getByRole('button', { name: 'Write the request' }).click()
  await page.getByText('Check your request').waitFor({ timeout: 40000 })
  await page.getByText('Check your request').scrollIntoViewIfNeeded()
  await wait(3500)
  await page.mouse.wheel(0, 420)
  await wait(2500)
  const postBtn = page.getByRole('button', { name: /^Post to / })
  await postBtn.scrollIntoViewIfNeeded()
  await wait(800)
  await postBtn.click()
  await page.waitForURL(/\/post\//, { timeout: 20000 })
  postId = page.url().split('/post/')[1].split(/[?#]/)[0]
  await caption(page, 'Posted. Credits are held only when someone accepts. Her exact spot stays hidden.')
  await wait(3500)

  // 4. Rafi, whose daily walk passes the library, accepts
  await caption(page, 'Rafi walks past the library every day, so he is matched first. He accepts.')
  await rafiPage.goto(`${base}/post/${postId}`)
  await rafiPage.getByRole('button', { name: 'I can help' }).click()
  await page.getByText('Is helping you').waitFor({ timeout: 20000 })
  await page.getByText('Is helping you').scrollIntoViewIfNeeded()
  await wait(3500)

  // 5. Chat
  await caption(page, 'They chat inside the request.')
  await rafiApi.client.from('messages').insert({ post_id: postId, body: 'On my way, 5 minutes. Which table?' })
  const msg = page.getByPlaceholder('Message')
  await msg.scrollIntoViewIfNeeded()
  await page.getByText('On my way, 5 minutes').waitFor({ timeout: 15000 })
  await wait(1200)
  await msg.click()
  await msg.pressSequentially('2nd floor, near the window', { delay: 35 })
  await page.getByRole('button', { name: 'Send', exact: true }).click()
  await wait(2500)

  // 6. QR handshake: Rafi shows his code, Mitu confirms it
  await caption(page, 'They meet. Rafi shows his QR code; Mitu confirms it. That is the proof the help happened.')
  await rafiPage.reload()
  await rafiPage.getByRole('button', { name: 'Show my code' }).click()
  const qrCard = rafiPage.locator('div').filter({ has: rafiPage.getByText('QR handshake', { exact: true }) }).last()
  await rafiPage.getByText('Valid for 10 minutes').waitFor()
  await wait(500)
  const shot = await qrCard.screenshot()
  const code = (await qrCard.innerText()).match(/\b\d{6}\b/)?.[0] ?? (await qrCard.innerText()).replace(/\D/g, '').slice(0, 6)
  await page.getByText('QR handshake', { exact: true }).scrollIntoViewIfNeeded()
  await inset(page, `data:image/png;base64,${shot.toString('base64')}`, "Rafi's phone")
  await wait(3000)
  await caption(page, 'No camera in this recording, so Mitu types the 6 digits under the QR code.')
  const codeBox = page.getByLabel('Handshake code')
  await codeBox.scrollIntoViewIfNeeded()
  await codeBox.pressSequentially(code, { delay: 120 })
  await wait(500)
  await page.getByRole('button', { name: 'Confirm', exact: true }).click()
  await wait(1500)
  await inset(page, '', '')
  await caption(page, 'Done. The held credits go to Rafi. One hour of help is worth the same for everyone.')
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'smooth' }))
  await wait(4500)

  // 7. Credits
  await page.goto(`${base}/wallet`)
  await page.waitForTimeout(1200)
  await caption(page, 'Mitu spent a credit, Rafi earned it. Every credit is in a ledger: held, released, earned.')
  await wait(4000)

  // 8. My way: on-the-way matching and Your week
  await page.goto(`${base}/route`)
  await page.waitForTimeout(1800)
  await caption(page, 'My way: save your daily trip and get asks along it. Route Twins find people on the same trip.')
  await wait(4500)
  // the card's top just under the caption (the header and caption cover about 130 px)
  await page.evaluate(() => {
    const el = document.getElementById('way-week')
    if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 150, behavior: 'smooth' })
  })
  await caption(page, 'Your week: how far you walked, rode or took the bus, and the CO2 saved next to a car.')
  await wait(5000)

  // 9. Map
  await page.goto(`${base}/nearby`)
  await page.waitForTimeout(2000)
  await caption(page, 'Nearby: requests on the map of your circle. Urgent ones, like blood, come first.')
  await wait(4500)

  // 10. Tours
  await page.goto(`${base}/tours`)
  await page.waitForTimeout(1500)
  await caption(page, 'Tours with friends: end-to-end encrypted chat, calls, a shared map, costs and tickets.')
  await wait(4500)

  // 11. Games
  await page.goto(`${base}/games`)
  await page.waitForTimeout(1500)
  await caption(page, 'Six short daily games about the app ideas, with streaks and badges.')
  await wait(4000)

  // 12. End
  await caption(page, '')
  await card(page, `<p style="margin:0;font:600 30px/1.15 system-ui,sans-serif">Haatmilao</p>
    <p style="margin:0;max-width:28ch;color:#4a4740">Relay chains, Spare Minutes, Route Twins, on-the-way help and the QR handshake</p>
    <p style="margin:6px 0 0;font:500 16px/1.4 system-ui,sans-serif;color:#0f7a4d">haatmilao.vercel.app</p>
    <p style="margin:0;font-size:13px;color:#7a766d">Free and mobile-first. Installs on Android and iPhone.</p>`)
  await wait(5000)
} finally {
  const seconds = await stop()
  await ctx.close()
  await rafiCtx.close()
  await browser.close()
  console.log(`video: ${final} (${seconds.toFixed(1)} s)`)
  console.log('post used in the video:', postId || '(none)')
}
