// Opportunities, checked with real browsers:
//   Mitu posts a room to let with 2 photos (made smaller on the phone), sees them, deletes one.
//   Mitu posts a job; Rafi applies with ONE tap using the CV saved on his profile (copied to the ad).
//   Mitu marks the room as rented and deletes the job: the photos and the CV are gone from storage.
// Rafi's profile CV is a tiny test PDF; if he had none before, it is removed at the end.
// Run: node scripts/e2e-opportunities.mjs [base url, default https://haatmilao.vercel.app | dist]
import { existsSync } from 'node:fs'
import { deflateSync } from 'node:zlib'
import { chromium } from 'playwright-core'
import { loadEnv, demoUser } from './lib/env.mjs'
import { DIST_BASE, serveDist } from './lib/dist.mjs'

const fromDist = process.argv[2] === 'dist'
const base = fromDist ? DIST_BASE : (process.argv[2] ?? 'https://haatmilao.vercel.app')
const shots = process.env.TEMP ?? '.'
const env = loadEnv()
const { client: mitu, id: mituId } = await demoUser(env, { email: 'mitu.demo@haatmilao.test', name: 'Mitu Rahman' })
const { client: rafi, id: rafiId } = await demoUser(env, { email: 'rafi.demo@haatmilao.test', name: 'Rafi' })
const ok = (cond, what) => {
  if (!cond) throw new Error(`FAILED: ${what}`)
  console.log(`ok  ${what}`)
}
const tag = Math.random().toString(36).slice(2, 7)

// a real coloured picture (a PNG made here: 320x240, one colour per photo), so the ad shows something
function png(r, g, b, w = 320, h = 240) {
  const row = Buffer.concat([Buffer.from([0]), Buffer.alloc(w * 3).map((_, i) => [r, g, b][i % 3])])
  const raw = deflateSync(Buffer.concat(Array(h).fill(row)))
  const crc = (buf) => {
    let c = ~0
    for (const x of buf) for (let k = 0, v = (c ^ x) & 255; k < 8; k++) (v = v & 1 ? 0xedb88320 ^ (v >>> 1) : v >>> 1), k === 7 && (c = (c >>> 8) ^ v)
    return ~c >>> 0
  }
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length)
    const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td))
    return Buffer.concat([len, td, c])
  }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', raw), chunk('IEND', Buffer.alloc(0))])
}
const PDF = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n')

// Rafi's profile CV (one-tap apply)
const { data: before } = await rafi.from('profile_private').select('cv_path').eq('user_id', rafiId).single()
const hadCv = Boolean(before?.cv_path)
if (!hadCv) {
  const up = await rafi.storage.from('cvs').upload(`profile/${rafiId}.pdf`, PDF, { contentType: 'application/pdf', upsert: true })
  if (up.error) throw up.error
  const { error } = await rafi.rpc('set_profile_cv', { p_has: true })
  if (error) throw error
}

const chrome = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe']
const browser = await chromium.launch({ executablePath: chrome.find((p) => existsSync(p)) ?? chrome[0] })

async function openAs(who) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' })
  if (fromDist) await serveDist(context)
  const page = await context.newPage()
  page.on('pageerror', (e) => console.log(`  [${who} page error] ${e.message}`))
  await page.goto(`${base}/login`)
  await page.getByRole('button', { name: 'I understand' }).click({ timeout: 4000 }).catch(() => {})
  await page.locator('button:has-text("with email"), input[type=email]').first().click() // laptop: a button opens the form
  await page.fill('input[type=email]', `${who}.demo@haatmilao.test`)
  await page.fill('input[type=password]', env.DEMO_PASSWORD)
  await page.click('button[type=submit]')
  await page.waitForURL(`${base}/`)
  await page.evaluate((id) => localStorage.setItem(`hm-permissions-asked:${id}`, '1'), who === 'mitu' ? mituId : rafiId)
  return page
}

const made = []
try {
  const pm = await openAs('mitu')

  // ---- a room with two photos ----
  await pm.goto(`${base}/opportunities/new`)
  await pm.getByRole('radio', { name: 'Room to let' }).click()
  await pm.getByPlaceholder('Room for a female student').fill(`Test room ${tag}`)
  await pm.getByPlaceholder('6500').fill('7000')
  await pm.locator('input[type=file][multiple]').setInputFiles([
    { name: 'a.png', mimeType: 'image/png', buffer: png(15, 122, 77) },
    { name: 'b.png', mimeType: 'image/png', buffer: png(214, 160, 60) },
  ])
  await pm.getByRole('img', { name: 'Room photo 2' }).waitFor()
  ok(true, 'two photos picked, previews shown')
  await pm.getByRole('button', { name: 'Post it' }).click()
  await pm.waitForURL(/\/to-let\/[0-9a-f-]{36}$/, { timeout: 30000 })
  await pm.getByRole('button', { name: 'Not now' }).click() // "Share it?"
  const roomId = pm.url().split('/').pop()
  made.push(roomId)
  await pm.locator('a img[alt="Room photo 2"]').waitFor({ timeout: 20000 })
  const { data: room } = await mitu.from('listings').select('photos').eq('id', roomId).single()
  ok(room.photos.length === 2 && room.photos.every((p) => p.startsWith(`${roomId}/`) && p.endsWith('.jpg')), 'the ad lists 2 photos, stored as small JPEGs under the ad')
  const files = async (id) => ((await mitu.storage.from('listing-photos').list(id)).data ?? []).length
  ok((await files(roomId)) === 2, 'both photo files are in storage')
  await pm.waitForFunction(() => [...document.querySelectorAll('a img[alt^="Room photo"]')].every((i) => i.complete && i.naturalWidth > 0), null, { timeout: 20000 })
  ok(true, 'the photos load on the ad (public links pass the security rules)')
  await pm.screenshot({ path: `${shots}/opp-room.png`, fullPage: true })

  await pm.getByRole('button', { name: 'Delete photo 1' }).click()
  await pm.getByText('1 of 6').waitFor({ timeout: 20000 })
  ok((await files(roomId)) === 1, 'deleting a photo removes its file')

  // ---- a job; Rafi applies with one tap ----
  const { data: job, error: jErr } = await mitu
    .from('listings')
    .insert({ kind: 'job', title: `Test job ${tag}`, org: 'Test team', field: 'software', work_mode: 'remote' })
    .select('id')
    .single()
  if (jErr) throw jErr
  made.push(job.id)
  const pr = await openAs('rafi')
  await pr.goto(`${base}/opportunities/${job.id}`)
  await pr.getByRole('switch', { name: /CV from my profile/ }).waitFor({ timeout: 20000 })
  await pr.getByRole('button', { name: 'Apply with my CV' }).click()
  await pr.getByText('Your application').waitFor({ timeout: 20000 })
  const { data: app } = await mitu.from('applications').select('cv_path').eq('listing_id', job.id).single()
  ok(app.cv_path === `${job.id}/${rafiId}.pdf`, 'one tap: Rafi\'s profile CV was sent with the application')
  const cvs = async () => ((await mitu.storage.from('cvs').list(job.id)).data ?? []).length
  ok((await cvs()) === 1, 'Mitu (the poster) can see the CV file')

  // ---- done and delete clean up storage ----
  pm.on('dialog', (d) => d.accept())
  await pm.goto(`${base}/opportunities/${roomId}`)
  await pm.getByRole('button', { name: 'Mark as rented' }).click()
  await pm.waitForURL(`${base}/to-let`)
  const { data: closed } = await mitu.from('listings').select('active, photos').eq('id', roomId).single()
  ok(!closed.active && closed.photos.length === 0 && (await files(roomId)) === 0, 'marked as rented: hidden, photos deleted')

  await pm.goto(`${base}/opportunities/${job.id}`)
  await pm.getByRole('button', { name: 'Delete ad' }).click()
  await pm.waitForURL(`${base}/opportunities`)
  const { data: gone } = await mitu.from('listings').select('id').eq('id', job.id).maybeSingle()
  ok(!gone && (await cvs()) === 0, 'deleted ad: the ad, its application and the CV are gone')
  made.length = 0

  await pm.goto(`${base}/opportunities/${roomId}`)
  await pm.getByRole('button', { name: 'Delete ad' }).click()
  await pm.waitForURL(`${base}/to-let`)
  console.log('\nAll opportunity checks passed.')
} finally {
  for (const id of made) {
    const { data } = await mitu.storage.from('listing-photos').list(id)
    if (data?.length) await mitu.storage.from('listing-photos').remove(data.map((f) => `${id}/${f.name}`))
    await mitu.from('listings').delete().eq('id', id)
  }
  if (!hadCv) {
    await rafi.storage.from('cvs').remove([`profile/${rafiId}.pdf`])
    await rafi.rpc('set_profile_cv', { p_has: false })
  }
  await browser.close()
}
