// Browser check of making and changing a game: node scripts/e2e-game-drafts.mjs [dist|url] [folder for pictures]
// Rafi uploads a game on a computer (two links, features, banner, look), the admin approves it, then: a new version
// waits as a draft while people see the old page; the admin sees old and new; a look change is live at once; a save
// from a phone keeps the values only a computer shows. Everything made here is deleted at the end.
import assert from 'node:assert/strict'
import { launch, signedIn, openContext } from './lib/look.mjs'

const [target = 'dist', out] = process.argv.slice(2)
const [rafi, mitu, admin] = await Promise.all([signedIn('rafi.demo@haatmilao.test'), signedIn('mitu.demo@haatmilao.test'), signedIn('admin.one@haatmilao.test')])
const browser = await launch()
const ok = (what) => console.log('✔', what)
const shot = async (p, name, fullPage = false) => { if (out) { await p.waitForTimeout(500); await p.screenshot({ path: `${out}/${name}.jpg`, type: 'jpeg', fullPage }) } }
const row = async (who, id) => (await who.db.from('hub_games').select('*').eq('id', id).maybeSingle()).data
let id
const folders = new Set()
try {
  const pc = await openContext(browser, { target, user: rafi, width: 1440 })
  const page = await pc.ctx.newPage()
  const box = (p, name) => p.getByLabel(name, { exact: true })
  await page.goto(pc.base + '/games/new')
  await page.getByText('Only upload or link games you made or have permission to share.').waitFor()
  await page.locator('input[required]').fill('Draft Test Game')
  const files = page.locator('input[type=file]')
  await files.nth(0).setInputFiles('demo-games/firefly-jar.html')
  await files.nth(1).setInputFiles('demo-games/cover.png')
  await files.nth(2).setInputFiles(['demo-games/screenshot-phone.png', 'demo-games/cover.png'])
  await files.nth(3).setInputFiles('demo-games/cover.png')
  await box(page, 'Link 1').fill('https://bit.ly/x')
  await page.getByText('This site is not on the list above.').waitFor()
  await box(page, 'Link 1').fill('https://store.steampowered.com/app/1/x')
  await page.getByRole('button', { name: 'Add another link' }).click()
  await box(page, 'Link 2').fill('https://me.itch.io/draft-test')
  await page.getByLabel('Features').fill('Two players\nWorks offline')
  await page.getByLabel('Controls').fill('Arrow keys')
  await page.getByRole('group', { name: 'Page layout' }).getByRole('button', { name: 'Poster' }).click()
  const preview = page.locator('[inert]')
  assert.match(await preview.innerText(), /Draft Test Game[\s\S]*Steam[\s\S]*itch\.io[\s\S]*Two players[\s\S]*Arrow keys/)
  await shot(page, 'upload-1440')
  ok('the form shows the page as it will be; a site that is not on the list is refused')
  await page.getByRole('button', { name: 'Send for review' }).click()
  await page.waitForURL(/\/games\/g\/[0-9a-f-]{36}$/, { timeout: 40000 })
  id = page.url().split('/').pop()
  let g = await row(rafi, id)
  folders.add(g.web_file.split('/').slice(0, 2).join('/'))
  assert.deepEqual([g.status, g.links.length, g.extra.controls, g.extra.features.length, g.look.layout, Boolean(g.extra.banner)], ['pending', 2, 'Arrow keys', 2, 'poster', true])
  ok('uploaded with links, features, banner and look')

  const approve = async () => {
    const q = (await admin.db.rpc('admin_games_queue')).data.find((x) => x.id === id)
    const { error } = await admin.db.rpc('admin_review_game', { p_id: id, p_decision: 'approve', p_reason: '', p_seen: q.updated_at })
    if (error) throw error
  }
  await approve()

  // ---------- a new version from "My games" ----------
  await page.goto(pc.base + '/games/mine')
  const card = page.locator('.glass', { hasText: 'Draft Test Game' }).last()
  await card.getByRole('link', { name: 'New version' }).click()
  await box(page, 'Version').fill('2.0')
  await page.getByLabel('What’s new').fill('A second level')
  await page.locator('input[type=file]').nth(0).setInputFiles('demo-games/firefly-jar.html')
  await page.getByRole('button', { name: 'Save and send for review' }).click()
  await page.waitForURL(/new=1$/, { timeout: 40000 })
  await page.getByRole('button', { name: 'Show the live page' }).waitFor()
  await page.getByText('A second level').waitFor()
  await page.getByRole('button', { name: 'Show the live page' }).click()
  await page.getByText('A second level').waitFor({ state: 'detached' })
  g = await row(mitu, id)
  assert.deepEqual([g.status, g.version, g.whats_new], ['approved', '1.0', ''])
  assert.equal((await mitu.db.from('hub_drafts').select('game_id').eq('game_id', id)).data.length, 0)
  ok('the new version waits, others still see version 1.0 and no draft')
  await page.goto(pc.base + '/games/mine')
  await card.getByText('1.0 → 2.0').waitFor()
  await shot(page, 'mine-1440')

  const boss = await openContext(browser, { target, user: admin, width: 1280 })
  const desk = await boss.ctx.newPage()
  await desk.goto(boss.base + '/admin?tab=uploads')
  const review = desk.locator('.glass', { hasText: 'Draft Test Game' }).last()
  await review.getByText('Update of a live game').waitFor()
  const seen = await review.innerText()
  assert.match(seen, /Version\s+Old:\s*1\.0\s+New:\s*2\.0/)
  assert.match(seen, /Browser game\s+New file/)
  await shot(desk, 'review-1280')
  await review.getByRole('button', { name: 'Approve' }).click()
  await review.waitFor({ state: 'detached' })
  g = await row(mitu, id)
  assert.deepEqual([g.version, g.whats_new, g.extra.controls], ['2.0', 'A second level', 'Arrow keys'])
  ok('the admin sees old and new; approving puts version 2.0 online')

  // ---------- only the look ----------
  await page.goto(`${pc.base}/games/g/${id}/edit?part=look`)
  await page.getByRole('group', { name: 'Page layout' }).getByRole('button', { name: 'Side by side' }).click()
  await shot(page, 'look-1440')
  await page.getByRole('button', { name: 'Save the look' }).click()
  await page.waitForURL(new RegExp(`/games/g/${id}$`))
  g = await row(mitu, id)
  assert.deepEqual([g.status, g.look.layout], ['approved', 'side'])
  assert.equal((await rafi.db.from('hub_drafts').select('game_id').eq('game_id', id)).data.length, 0)
  await shot(page, 'side-1440', true)
  ok('a look change is live at once, no review')

  // ---------- phone ----------
  const phone = await openContext(browser, { target, user: rafi, width: 375, height: 812 })
  const small = await phone.ctx.newPage()
  await small.goto(phone.base + '/games')
  assert.equal(await small.getByRole('link', { name: 'My games' }).isVisible(), false)
  await small.goto(`${phone.base}/games/g/${id}/edit`)
  await small.getByLabel('One line about it').fill('Changed on a phone')
  assert.equal(await small.getByLabel('Controls').count(), 0)
  await shot(small, 'edit-375', true)
  await small.getByRole('button', { name: 'Save and send for review' }).click()
  await small.waitForURL(/new=1$/, { timeout: 40000 })
  await small.getByRole('button', { name: 'Show the live page' }).waitFor()
  await small.getByText('Changed on a phone').waitFor()
  await shot(small, 'page-375', true)
  await approve()
  g = await row(mitu, id)
  assert.deepEqual([g.tagline, g.extra.controls, g.extra.features.length, g.look.layout, g.links.length, Boolean(g.extra.banner)], ['Changed on a phone', 'Arrow keys', 2, 'side', 2, true])
  ok('a save from a phone keeps the banner, features, controls and look')
} finally {
  await browser.close()
  if (id) await rafi.db.rpc('delete_game', { p_id: id })
  for (const f of folders) for (const b of ['game-files', 'game-media']) {
    const { data } = await rafi.db.storage.from(b).list(f)
    if (data?.length) await rafi.db.storage.from(b).remove(data.map((x) => `${f}/${x.name}`))
  }
  console.log('cleaned up')
}
process.exit(0)
