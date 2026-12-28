// Profile photo, checked in a real browser: Rafi adds a photo in Settings, it is stored small
// (a square JPEG in his own folder), shows in the top bar, then he removes it and the file is gone. Then the same in Edit profile, with the post option.
// Run: node scripts/e2e-profile-photo.mjs [base url, default https://haatmilao.vercel.app | dist]
import { existsSync } from 'node:fs'
import { deflateSync } from 'node:zlib'
import { chromium } from 'playwright-core'
import { loadEnv, demoUser } from './lib/env.mjs'
import { DIST_BASE, serveDist } from './lib/dist.mjs'

const fromDist = process.argv[2] === 'dist'
const base = fromDist ? DIST_BASE : (process.argv[2] ?? 'https://haatmilao.vercel.app')
const env = loadEnv()
const { client: rafi, id: rafiId } = await demoUser(env, { email: 'rafi.demo@haatmilao.test', name: 'Rafi' })
const ok = (cond, what) => {
  if (!cond) throw new Error(`FAILED: ${what}`)
  console.log(`ok  ${what}`)
}

// a 600x400 picture (not square), so the square crop is exercised
function png(w = 600, h = 400) {
  const row = Buffer.concat([Buffer.from([0]), Buffer.alloc(w * 3).map((_, i) => [40, 140, 90][i % 3])])
  const raw = deflateSync(Buffer.concat(Array(h).fill(row)))
  const table = Array.from({ length: 256 }, (_, n) => {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    return c >>> 0
  })
  const crc = (b) => {
    let c = ~0
    for (const x of b) c = table[(c ^ x) & 255] ^ (c >>> 8)
    return ~c >>> 0
  }
  const chunk = (type, data) => {
    const len = Buffer.alloc(4)
    len.writeUInt32BE(data.length)
    const td = Buffer.concat([Buffer.from(type), data])
    const c = Buffer.alloc(4)
    c.writeUInt32BE(crc(td))
    return Buffer.concat([len, td, c])
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(w, 0)
  ihdr.writeUInt32BE(h, 4)
  ihdr[8] = 8
  ihdr[9] = 2
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', raw), chunk('IEND', Buffer.alloc(0))])
}

const chrome = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe']
const browser = await chromium.launch({ executablePath: chrome.find((p) => existsSync(p)) ?? chrome[0] })
try {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' })
  if (fromDist) await serveDist(context)
  const page = await context.newPage()
  page.on('pageerror', (e) => console.log(`  [page error] ${e.message}`))
  page.setDefaultTimeout(12000)
  await page.goto(`${base}/login`)
  await page.getByRole('button', { name: 'I understand' }).click({ timeout: 4000 }).catch(() => {})
  await page.locator('button:has-text("with email"), input[type=email]').first().click() // laptop: a button opens the form
  await page.fill('input[type=email]', 'rafi.demo@haatmilao.test')
  await page.fill('input[type=password]', env.DEMO_PASSWORD)
  await page.click('button[type=submit]')
  await page.waitForURL(`${base}/`)
  await page.evaluate((id) => localStorage.setItem(`hm-permissions-asked:${id}`, '1'), rafiId)

  await page.goto(`${base}/settings/profile`)
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: /profile photo/ }).click()])
  await chooser.setFiles({ name: 'me.png', mimeType: 'image/png', buffer: png() })
  await page.getByRole('button', { name: 'Use this photo' }).click()
  await page.getByRole('button', { name: 'Remove' }).waitFor({ timeout: 30000 })
  const { data: p } = await rafi.from('profiles').select('avatar').eq('id', rafiId).single()
  ok(p.avatar?.startsWith(`${rafiId}/`) && p.avatar.endsWith('.jpg'), 'the photo is saved in Rafi\'s own folder as a JPEG')
  const { data: file } = await rafi.storage.from('avatars').download(p.avatar)
  const bytes = Buffer.from(await file.arrayBuffer())
  ok(bytes.length < 60_000, `it was made small on the phone (${Math.round(bytes.length / 1024)} KB)`)
  await page.screenshot({ path: `${process.env.TEMP ?? '.'}/profile-photo.png` })
  const size = await page.evaluate(async (src) => {
    const img = new Image()
    img.src = src
    await img.decode()
    return [img.naturalWidth, img.naturalHeight]
  }, await page.locator('.app-bottom-nav img').first().getAttribute('src'))
  ok(size[0] === size[1] && size[0] <= 640, `square and at most 640 px (${size.join('x')}), shown in the bottom bar`)

  await page.getByRole('button', { name: 'Remove' }).click()
  await page.getByRole('button', { name: 'Add photo' }).waitFor({ timeout: 20000 })
  const { data: after } = await rafi.from('profiles').select('avatar').eq('id', rafiId).single()
  const { data: left } = await rafi.storage.from('avatars').list(rafiId)
  ok(after.avatar === null && (left ?? []).length === 0, 'removing it clears the profile and deletes the file')

  // the same in Edit profile, with the change opened as a post (nothing is posted)
  await page.goto(`${base}/me`)
  await page.getByRole('button', { name: 'Edit profile' }).first().click()
  const edit = page.getByRole('dialog', { name: 'Edit profile' })
  const [again] = await Promise.all([page.waitForEvent('filechooser'), edit.getByRole('button', { name: 'Add a profile photo' }).click()])
  await again.setFiles({ name: 'me.png', mimeType: 'image/png', buffer: png() })
  await page.getByRole('button', { name: 'Use this photo' }).click()
  const also = edit.getByLabel('Also post this update')
  await also.waitFor({ timeout: 30000 })
  ok(!(await also.isChecked()), 'Edit profile sets the photo too, and posting it is off until chosen')
  await also.check()
  await edit.getByRole('button', { name: 'Save', exact: true }).click()
  const post = page.getByRole('dialog', { name: 'Create a post' })
  await post.waitFor()
  ok((await post.locator('textarea').inputValue()) === 'I have a new profile photo.' && (await post.locator('ul img').count()) === 1, 'the post opens with the words and the photo, ready to change')
  await page.screenshot({ path: `${process.env.TEMP ?? '.'}/profile-post.png` })
  console.log('\nAll profile photo checks passed.')
} catch (e) {
  await browser.contexts()[0]?.pages()[0]?.screenshot({ path: `${process.env.TEMP ?? '.'}/profile-photo-failed.png` }).catch(() => {})
  throw e
} finally {
  const { data: left } = await rafi.storage.from('avatars').list(rafiId)
  if (left?.length) await rafi.storage.from('avatars').remove(left.map((f) => `${rafiId}/${f.name}`))
  await rafi.from('profiles').update({ avatar: null }).eq('id', rafiId)
  await browser.close()
}
