// Pictures of an admin page with made-up numbers (the test accounts are no admins). Nothing is written.
//   node scripts/admin-look.mjs <folder> [tab]
import { launch, openContext, signedIn } from './lib/look.mjs'
const [out, tab = 'storage'] = process.argv.slice(2)
const user = await signedIn(), b = await launch(), now = new Date().toISOString()
const storage = { used: 7.6e8, wall: 1073741824, buckets: [{ id: 'feed-media', bytes: 6.1e8, files: 212 }, { id: 'tour-files', bytes: 1.1e8, files: 40 }, { id: 'cvs', bytes: 4e6, files: 9 }],
  posts: [{ id: 'a', author: 'Nusrat Jahan', body: 'The whole programme of the cultural evening, all three hours', story: false, created_at: now, bytes: 3.1e8 }, { id: 'b', author: 'Rafi', body: '', story: true, created_at: now, bytes: 1.2e8 }] }
for (const [w, theme, lang] of [[375, 'light', 'en'], [1280, 'dark', 'bn']]) {
  const { ctx, base } = await openContext(b, { user, width: w, height: 900, theme, lang })
  const p = await ctx.newPage()
  const say = (x) => (q) => (q.request().method() === 'OPTIONS' ? q.fallback() : q.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(x) }))
  await p.route('**/rpc/my_admin_status', say({ app_admin: true, circles: [], banned: false }))
  await p.route('**/rpc/admin_storage', say(storage))
  await p.goto(`${base}/admin?tab=${tab}`)
  await p.waitForTimeout(2000)
  console.log(new URL(p.url()).pathname, w, 'sideways scroll:', await p.evaluate(() => document.documentElement.scrollWidth - innerWidth))
  await p.screenshot({ path: `${out}/admin-${tab}-${w}.png` })
  await ctx.close()
}
await b.close()
