// How fast do the photos and videos of the feed come up? Opens Home on a phone twice (first visit, then again) on a
// slowed line and prints when each picture is there and how much was downloaded. About 40 seconds.
//   node scripts/feed-speed.mjs [dist|https://haatmilao.vercel.app]
// "dist" cannot show the second visit: Playwright switches the browser's cache off when it answers requests itself.
import { launch, openContext, signedIn } from './lib/look.mjs'

const target = process.argv[2] ?? 'https://haatmilao.vercel.app'
const user = await signedIn(process.env.WHO ?? 'mitu.demo@haatmilao.test')
const browser = await launch()
try {
  const { ctx, base } = await openContext(browser, { target, user, width: 390, height: 844, reduce: true })
  const page = await ctx.newPage()
  const cdp = await ctx.newCDPSession(page)
  await cdp.send('Network.enable')
  // a normal phone line in Dhaka: 10 Mbit down, 60 ms on top of the real distance
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 60, downloadThroughput: (10 * 1024 * 1024) / 8, uploadThroughput: (3 * 1024 * 1024) / 8 })
  let files = new Map()
  const kinds = new Map()
  cdp.on('Network.requestWillBeSent', (e) => {
    const url = e.request.url
    if (/object\/sign\/feed-media/.test(url)) kinds.set(e.requestId, e.request.method === 'POST' ? 'links' : url.split('/').slice(-1)[0].split('?')[0])
  })
  cdp.on('Network.dataReceived', (e) => kinds.has(e.requestId) && add(kinds.get(e.requestId), e.encodedDataLength))
  cdp.on('Network.loadingFinished', (e) => kinds.has(e.requestId) && add(kinds.get(e.requestId), 0, 1))
  const add = (name, bytes, done = 0) => {
    const f = files.get(name) ?? { kb: 0, requests: 0 }
    files.set(name, { kb: f.kb + bytes / 1024, requests: f.requests + done })
  }

  for (const visit of ['first visit', 'second visit']) {
    files = new Map()
    const t0 = Date.now()
    await page.goto(base + '/', { waitUntil: 'commit' })
    await page.locator('article').first().waitFor({ timeout: 25000 })
    const words = Date.now() - t0
    // scroll through the first page of posts like a person, and note when each picture can be seen
    const seen = await page.evaluate(async (start) => {
      const out = []
      const box = [...document.querySelectorAll('article :is(.look-one, .look-tile)')]
      for (const b of box.slice(0, 6)) {
        const asked = Date.now()
        b.scrollIntoView({ block: 'center' })
        const ready = () => [...b.querySelectorAll('img, video')].some((m) => (m.tagName === 'IMG' ? m.complete && m.naturalWidth : m.readyState >= 2 || (m.poster && performance.getEntriesByName(m.poster).some((x) => x.responseEnd))))
        while (!ready() && Date.now() - asked < 9000) await new Promise((r) => setTimeout(r, 30))
        const m = b.querySelector('img, video')
        out.push({ what: m?.tagName ?? 'nothing', waited: Date.now() - asked, since: Date.now() - start, h: Math.round(b.getBoundingClientRect().height), natural: m && `${m.naturalWidth ?? m.videoWidth}x${m.naturalHeight ?? m.videoHeight}` })
      }
      return out
    }, t0)
    await page.waitForTimeout(1500)
    console.log(`\n${visit}: first post after ${words} ms`)
    console.table(seen)
    console.table([...files].map(([name, f]) => ({ name, requests: f.requests, kb: Math.round(f.kb) })))
  }
} finally {
  await browser.close()
}
