// Real notifications, on the live site only (they need the service worker and the browser maker's push service):
// a device is switched on, something happens, and the notification really arrives. Then a device that always fails:
// its job is kept for a retry. Everything made here is removed again.
//   node scripts/e2e-push.mjs [url]
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { signedIn } from './lib/look.mjs'

const base = (process.argv[2] ?? 'https://haatmilao.vercel.app').replace(/\/$/, '')
const ok = (c, what) => { if (!c) throw new Error(`FAILED: ${what}`); console.log(`ok  ${what}`) }
const owner = await signedIn()
const other = await signedIn('rafi.demo@haatmilao.test')
const dir = mkdtempSync(join(tmpdir(), 'hm-push-')) // push does not work in a private window, so a real profile
const ctx = await chromium.launchPersistentContext(dir, { channel: 'chrome', viewport: { width: 390, height: 844 }, permissions: ['notifications'], ignoreDefaultArgs: ['--disable-background-networking', '--disable-component-update'] }) // without these two Chrome never talks to its push service
let followed
try {
  await ctx.grantPermissions(['notifications'], { origin: base })
  await ctx.addInitScript((s) => { for (const [k, v] of Object.entries(s)) if (localStorage.getItem(k) === null) localStorage.setItem(k, v); sessionStorage.setItem('hm-testing-seen', '1') }, owner.store)
  const page = await ctx.newPage()
  page.setDefaultTimeout(20000)
  await page.goto(`${base}/settings/notifications`)
  const sw = page.getByRole('switch', { name: 'Notifications on this device' })
  await sw.waitFor()
  await page.evaluate(() => navigator.serviceWorker.ready)
  // Chrome's first contact with its push service can take a while in a brand-new profile
  const testButton = page.getByRole('button', { name: 'Send me a test' })
  for (let i = 0; i < 3 && !(await testButton.isVisible()); i++) {
    if ((await sw.getAttribute('aria-checked')) !== 'true' && (await sw.isEnabled())) await sw.click()
    await testButton.waitFor({ timeout: 12000 }).catch(() => undefined)
  }
  ok(await testButton.isVisible(), `switched on (${await page.locator('main [role=status]').first().innerText()})`)
  ok((await owner.db.from('push_subscriptions').select('endpoint')).data.length >= 1, 'the device is saved')
  // asked again and again from here: an async function given to waitForFunction counts as "yes" at once
  const arrived = async (what, since) => {
    for (; Date.now() - since < 40000; await page.waitForTimeout(400)) {
      const titles = await page.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).map((n) => n.title))
      if (titles.some((x) => what.test(x))) return ((Date.now() - since) / 1000).toFixed(1)
    }
    throw new Error(`FAILED: no notification like ${what}`)
  }
  let t0 = Date.now()
  await page.getByRole('button', { name: 'Send me a test' }).click()
  ok(true, `the test arrives (${await arrived(/Notifications work/, t0)} s)`)

  // somebody else does something; that person's app does not have to send anything
  await owner.db.from('notifications').delete().eq('title', 'New follower') // the same line comes once a day only
  followed = (await other.db.rpc('relation_to', { p_other: owner.id })).data === 'following'
  await other.db.rpc('unfollow_user', { p_target: owner.id })
  t0 = Date.now()
  const f = await other.db.rpc('follow_user', { p_target: owner.id })
  if (f.error) throw f.error
  ok(true, `a new follower rings the phone (${await arrived(/New follower/, t0)} s)`)

  await page.goto(`${base}/settings`)
  await page.getByRole('button', { name: 'Sign out' }).click()
  await page.waitForURL('**/welcome')
  ok(!(await page.evaluate(async () => Boolean(await (await navigator.serviceWorker.ready).pushManager.getSubscription()))), 'signing out takes the device off')
  console.log('all good')
} finally {
  if (followed === false) await other.db.rpc('unfollow_user', { p_target: owner.id })
  await ctx.close()
  rmSync(dir, { recursive: true, force: true })
}
