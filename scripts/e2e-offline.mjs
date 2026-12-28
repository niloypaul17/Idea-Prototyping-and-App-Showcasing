// The server cannot be reached and nothing is kept on the device: no page may say "nothing here", it has to say that it could
// not load. Nothing is written.
//   node scripts/e2e-offline.mjs [dist|url]     PAGES=/people,/history
import { launch, openContext, signedIn } from './lib/look.mjs'

const user = await signedIn(), browser = await launch(), bad = []
const { ctx, base } = await openContext(browser, { target: process.argv[2] ?? 'dist', user, width: 390, height: 844 })
// the profile answers, as when only the lists fail; everything else is a dead line
await ctx.route(/supabase\.co\/(rest|functions|storage)\//, (r) => (/\/rest\/v1\/(profiles|profile_private|circle_members|circles|rpc\/my_(credits|admin_status|top_community))\b/.test(r.request().url()) ? r.fallback() : r.abort('internetdisconnected')))
const PAGES = (process.env.PAGES ?? '/,/nearby,/events,/opportunities,/opportunities?kind=tuition,/to-let,/games,/games/mine,/messages,/notifications,/me,/wallet,/history,/spare,/route,/tag/test,/active,/games/daily,/opportunities/x,/to-let/x,/feed/x,/u/x,/events/x,/messages/x').split(',')
await Promise.all([0, 1, 2].map(async (n) => {
  for (const path of PAGES.filter((_, i) => i % 3 === n)) {
    const page = await ctx.newPage()
    await page.goto(base + path)
    const failed = page.getByRole('button', { name: 'Try again' }).first()
    const shown = await page.getByRole('navigation').first().waitFor({ timeout: 15000 }).then(() => true, () => false) // past the start screen
    const said = shown && await failed.waitFor({ timeout: 25000 }).then(() => true, () => false)
    const empty = await page.locator('[data-empty]').allInnerTexts()
    console.log(`${said ? '✔' : '✘'} ${path}${empty.length ? `   SAYS: ${empty.map((x) => x.split('\n')[0]).join(' | ')}` : ''}`)
    if (!said || empty.length) bad.push(path)
    if (process.env.OUT) await page.screenshot({ path: `${process.env.OUT}/offline${path.replace(/\W/g, '_')}.png` })
    await page.close()
  }
}))
await browser.close()
if (bad.length) { console.error('wrong:', bad.join(' ')); process.exit(1) }
