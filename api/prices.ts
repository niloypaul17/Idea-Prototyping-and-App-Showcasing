// Live prices for one hotel on the Stay page. Only the hotel's public name and position, the dates and the number
// of guests come in; no account or personal data is sent anywhere. Sources, both free and without a key:
// Xotelo (hotel list and nightly prices) and open.er-api.com (US dollar to taka).
import { cityFor, matchHotel, type ListedHotel } from '../src/lib/hotelPrices.js'

const lists = new Map<string, { at: number; hotels: ListedHotel[] }>() // kept while this server instance lives
let taka: { at: number; rate: number } | null = null
const DAY = 86_400_000

async function getJson(url: string) {
  const r = await fetch(url, { headers: { Accept: 'application/json', 'User-Agent': 'Haatmilao/1.0' }, signal: AbortSignal.timeout(9_000) })
  if (!r.ok) throw new Error(`${new URL(url).host} ${r.status}`)
  return r.json()
}

async function cityHotels(city: string) {
  const kept = lists.get(city)
  if (kept && Date.now() - kept.at < DAY) return kept.hotels
  type Row = { key: string; name: string; geo?: { latitude?: number; longitude?: number } }
  const page = async (offset: number) => (await getJson(`https://data.xotelo.com/api/list?location_key=${city}&limit=100&offset=${offset}`)).result as { total_count: number; list: Row[] }
  const first = await page(0)
  const rest = await Promise.all(Array.from({ length: Math.min(9, Math.ceil(first.total_count / 100) - 1) }, (_, i) => page((i + 1) * 100)))
  const hotels = [first, ...rest].flatMap((p) => p.list).flatMap((h) => (h.geo?.latitude && h.geo.longitude ? [{ key: h.key, name: h.name, lat: h.geo.latitude, lng: h.geo.longitude }] : []))
  lists.set(city, { at: Date.now(), hotels })
  return hotels
}

async function takaRate() {
  if (taka && Date.now() - taka.at < DAY) return taka.rate
  try {
    const rate = Number((await getJson('https://open.er-api.com/v6/latest/USD')).rates?.BDT)
    if (rate > 0) taka = { at: Date.now(), rate }
    return rate > 0 ? rate : null
  } catch {
    return null // prices still show in dollars
  }
}

export default async function handler(
  req: { method?: string; query?: Record<string, string | string[] | undefined> },
  res: { status: (n: number) => { json: (b: unknown) => void }; setHeader: (k: string, v: string) => void },
) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'GET only' })
  const q = req.query ?? {}
  const name = typeof q.name === 'string' ? q.name.slice(0, 120) : ''
  const at = { lat: Number(q.lat), lng: Number(q.lng) }
  const day = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) ? v : '')
  const checkin = day(q.checkin)
  const checkout = day(q.checkout)
  const guests = Number(q.guests)
  if (!name || !checkin || !checkout || checkout <= checkin || !Number.isInteger(guests) || guests < 1 || guests > 10 || !Number.isFinite(at.lat) || !Number.isFinite(at.lng))
    return res.status(400).json({ error: 'Missing or wrong details.' })

  res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=3600')
  const nothing = { matched: '', offers: [], bdt: null }
  const city = cityFor(at)
  if (!city) return res.status(200).json(nothing)
  try {
    const hotel = matchHotel(name, at, await cityHotels(city.key))
    if (!hotel) return res.status(200).json(nothing)
    const data = await getJson(`https://data.xotelo.com/api/rates?hotel_key=${encodeURIComponent(hotel.key)}&chk_in=${checkin}&chk_out=${checkout}&adults=${guests}&rooms=1&currency=USD`)
    const offers = ((data.result?.rates ?? []) as { name?: string; rate?: number }[])
      .flatMap((r) => (r.name && r.rate && r.rate > 0 ? [{ site: r.name, usd: r.rate }] : []))
      .sort((a, b) => a.usd - b.usd)
    return res.status(200).json({ matched: hotel.name, offers, bdt: offers.length ? await takaRate() : null })
  } catch (e) {
    res.setHeader('Cache-Control', 'no-store')
    return res.status(502).json({ error: 'Live prices are not available right now.', why: (e as Error).message })
  }
}
