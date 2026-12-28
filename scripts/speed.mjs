// How long until the content is there, opened a second time, on a phone with 4G (150 ms, 1.6 MB/s). Middle of 5 tries.
//   node scripts/speed.mjs [url]
import { launch, openContext, signedIn } from './lib/look.mjs'

const user = await signedIn(), browser = await launch()
const { ctx, base } = await openContext(browser, { target: process.argv[2] ?? 'https://haatmilao.vercel.app', user, width: 390, height: 844 })
const page = await ctx.newPage(), cdp = await ctx.newCDPSession(page)
await cdp.send('Network.enable')
const { data } = await user.db.from('listings').select('id').eq('active', true).eq('kind', 'job').limit(1)
const PAGES = { home: ['/', 'section[aria-label] article'], jobs: ['/opportunities', 'main a[href^="/opportunities/"] .font-semibold'], 'one job': [`/opportunities/${data[0].id}`, 'main h1, main h2'], events: ['/events', 'main a[href^="/events/"]'] }
for (const [name, [path, what]] of Object.entries(PAGES)) {
  const times = []
  for (let i = 0; i < 6; i++) {
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 1.6e6, uploadThroughput: 7e5 })
    const t = Date.now()
    await page.goto(base + path, { waitUntil: 'commit' })
    await page.waitForFunction((q) => document.querySelector(q), what, { timeout: 20000, polling: 'raf' }).catch(() => console.log(`${name}: nothing found`))
    if (i) times.push(Date.now() - t)
    await page.waitForTimeout(1500)
  }
  console.log(`${name}: ${times.sort((a, b) => a - b)[2]} ms (${times.join(', ')})`)
}
await browser.close()
