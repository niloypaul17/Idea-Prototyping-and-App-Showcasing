// Live check of the community games hub: upload -> review -> play in the sandbox. Proves a browser game
// can't use the network or reach the app (it must say NET_BLOCKED and ISOLATED). Cleans up after itself.
// Run: node scripts/e2e-game-hub.mjs   (password sign-in only, no emails)
import { existsSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { loadEnv, demoUser, must } from './lib/env.mjs'

const env = loadEnv()
const BASE = 'https://haatmilao.vercel.app'
const owner = await demoUser(env, { email: 'mitu.demo@haatmilao.test', name: 'Mitu' })
const admin = await demoUser(env, { email: 'admin.one@haatmilao.test', name: 'Admin' })
let fail = 0
const check = (name, ok, extra = '') => { console.log(`${ok ? '✔' : '✘'} ${name} ${ok ? '' : extra}`); if (!ok) fail++ }

const folder = `${owner.id}/${crypto.randomUUID()}`
const html = `<!doctype html><h1 id="t">GAME_OK</h1><script>
fetch('https://example.com').then(()=>t.textContent='NET_OPEN').catch(()=>{t.textContent='NET_BLOCKED'});
try{parent.document.title;t.dataset.iso='LEAK'}catch(e){t.dataset.iso='ISOLATED'}</script>`
const png = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='), (c) => c.charCodeAt(0))
must(await owner.client.storage.from('game-files').upload(`${folder}/game.html`, new Blob([html], { type: 'text/plain' }), { contentType: 'text/plain' }), 'upload html')
must(await owner.client.storage.from('game-media').upload(`${folder}/cover.png`, new Blob([png], { type: 'image/png' }), { contentType: 'image/png' }), 'upload cover')
const gameId = must(await owner.client.rpc('submit_game', {
  p_id: null, p_title: 'E2E Test Game', p_tagline: 'Sandbox check', p_description: 'Made by a test.', p_genre: 'puzzle',
  p_platforms: ['web'], p_tags: ['test'], p_version: '1.0', p_theme: { bg: '#101820', accent: '#ff7a00' },
  p_cover: `${folder}/cover.png`, p_shots: [], p_web_file: `${folder}/game.html`, p_dl_file: null, p_dl_name: null, p_dl_size: null, p_external_url: null,
}), 'submit')
try {
  must(await admin.client.rpc('admin_review_game', { p_id: gameId, p_decision: 'approve' }), 'approve')
  check('game approved', true)

  const chrome = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe']
  const browser = await chromium.launch({ executablePath: chrome.find((p) => existsSync(p)) ?? chrome[0] })
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })).newPage()
  await page.goto(`${BASE}/login`)
  await page.getByRole('button', { name: 'I understand' }).click({ timeout: 4000 }).catch(() => {})
  await page.locator('button:has-text("with email"), input[type=email]').first().click() // laptop: a button opens the form
  await page.fill('input[type=email]', 'arif.demo@haatmilao.test')
  await page.fill('input[type=password]', env.DEMO_PASSWORD)
  await page.click('button[type=submit]')
  await page.waitForURL(`${BASE}/`)
  await page.goto(`${BASE}/games/g/${gameId}`)
  await page.getByRole('button', { name: /Play in browser/ }).click({ timeout: 15000 })
  const frameEl = page.locator('iframe[title=Game]')
  await frameEl.waitFor({ timeout: 15000 })
  await page.waitForTimeout(3000)
  const frame = page.frames().find((f) => f.url().includes('play-frame.html'))
  const text = frame ? await frame.locator('#t').textContent({ timeout: 8000 }).catch(() => null) : null
  const iso = frame ? await frame.locator('#t').getAttribute('data-iso').catch(() => null) : null
  check('the game runs in the sandbox', text !== null, 'frame text: ' + text)
  check('the game could not use the network', text === 'NET_BLOCKED', `got ${text}`)
  check('the game could not reach the app', iso === 'ISOLATED', `got ${iso}`)
  await page.screenshot({ path: 'shots-v2/game-page-390.png' })
  await browser.close()
} finally {
  await owner.client.rpc('delete_game', { p_id: gameId })
  await owner.client.storage.from('game-files').remove([`${folder}/game.html`])
  await owner.client.storage.from('game-media').remove([`${folder}/cover.png`])
}
process.exit(fail ? 1 : 0)
