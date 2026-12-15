// Hotel search for the Stay map (/stay): asks the free OpenStreetMap Overpass service for lodging places in a
// box and returns a small clean list. It runs here, not in the browser, so the browser never talks to Overpass
// itself (Overpass blocks browsers), we can name the app politely as Overpass asks, and answers are cached for a
// day. Only a map box comes in, and no account or personal data is sent anywhere.
import { overpassQuery, parseHotels, parseNominatim, type Bounds } from '../src/lib/hotels.js'

const SERVERS = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter', 'https://overpass.kumi.systems/api/interpreter']
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : NaN)

export default async function handler(
  req: { method?: string; query?: Record<string, string | string[] | undefined> },
  res: { status: (n: number) => { json: (b: unknown) => void }; setHeader: (k: string, v: string) => void },
) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'GET only' })
  const q = req.query ?? {}
  const box: Bounds = { south: num(Number(q.south)), west: num(Number(q.west)), north: num(Number(q.north)), east: num(Number(q.east)) }
  const ok =
    Object.values(box).every(Number.isFinite) &&
    box.south < box.north && box.west < box.east &&
    box.north - box.south <= 0.25 && box.east - box.west <= 0.25 && // a town and its surroundings, not a country
    box.south >= 20 && box.north <= 27 && box.west >= 88 && box.east <= 93.5 // Bangladesh and its edges
  if (!ok) return res.status(400).json({ error: 'Pick an area inside Bangladesh and zoom in a little.' })
  const why: string[] = []
  for (const url of SERVERS) {
    try {
      const r = await fetch(url, {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'Haatmilao/1.0 (hotel map; https://haatmilao.vercel.app)' },
        body: new URLSearchParams({ data: overpassQuery(box) }),
        signal: AbortSignal.timeout(8_000),
      })
      if (!r.ok) {
        why.push(`${new URL(url).host} ${r.status}`)
        continue
      }
      const text = await r.text()
      let json: unknown
      try {
        json = JSON.parse(text)
      } catch {
        why.push(`${new URL(url).host} not JSON: ${text.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').slice(0, 220)}`)
        continue
      }
      res.setHeader('Cache-Control', 'public, s-maxage=86400, stale-while-revalidate=604800')
      const hotels = parseHotels(json)
      return res.status(200).json({ hotels, source: new URL(url).host, total: hotels.length })
    } catch (e) {
      why.push(`${new URL(url).host} ${(e as Error).name}`) // shown to the person only as a hint, no private data
    }
  }
  // Overpass refuses cloud servers (406/403), so ask Nominatim (also OpenStreetMap, fewer details). One question returns
  // at most 50 places, so the box is cut into four and each part is asked, one question a second as Nominatim requires.
  try {
    const found = new Map<string, ReturnType<typeof parseNominatim>[number]>()
    const mx = (box.west + box.east) / 2
    const my = (box.south + box.north) / 2
    const parts: Bounds[] = [
      { south: my, west: box.west, north: box.north, east: mx },
      { south: my, west: mx, north: box.north, east: box.east },
      { south: box.south, west: box.west, north: my, east: mx },
      { south: box.south, west: mx, north: my, east: box.east },
    ]
    const started = Date.now()
    outer: for (const q of ['hotel', 'guest house', 'resort']) {
      for (const p of parts) {
        if (Date.now() - started > 40_000) break outer // never keep a person waiting longer than this
        const r = await fetch(
          `https://nominatim.openstreetmap.org/search?format=jsonv2&extratags=1&limit=50&bounded=1&viewbox=${p.west},${p.north},${p.east},${p.south}&q=${encodeURIComponent(q)}`,
          { headers: { Accept: 'application/json', 'User-Agent': 'Haatmilao/1.0 (hotel map; https://haatmilao.vercel.app)' }, signal: AbortSignal.timeout(10_000) },
        )
        if (!r.ok) {
          why.push(`nominatim ${r.status}`)
          break outer
        }
        for (const h of parseNominatim(await r.json())) found.set(h.id, h)
        await new Promise((ok) => setTimeout(ok, 1100))
      }
    }
    if (found.size) {
      res.setHeader('Cache-Control', 'public, s-maxage=86400, stale-while-revalidate=604800')
      return res.status(200).json({ hotels: [...found.values()], source: 'nominatim', total: found.size })
    }
  } catch (e) {
    why.push(`nominatim ${(e as Error).name}`)
  }
  return res.status(502).json({ error: 'The hotel list is busy right now. Try again in a minute.', why })
}
