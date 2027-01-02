// The temperature for the top of Home: the next hours at one place, from MET Norway (free, no key, CC BY 4.0). Only a place
// rounded to 0.1 degree (about 11 km) comes in, no account and no exact position. Their rules: say who asks, and do not ask for
// the same place again within 3 hours outside the Nordic countries, so the answer is kept that long for everybody.
type Step = { time: string; data: { instant: { details: { air_temperature?: number } }; next_1_hours?: { summary: { symbol_code: string } }; next_6_hours?: { summary: { symbol_code: string } } } }
type Res = { status(n: number): { json(b: unknown): void }; setHeader(k: string, v: string): void }

/** One number of the address, in range and with one decimal, or null. */
export function coord(v: unknown, most: number): number | null {
  if (typeof v !== 'string' || !/^-?\d{1,3}(\.\d{1,8})?$/.test(v)) return null
  const n = Math.round(Number(v) * 10) / 10
  return Math.abs(n) <= most ? n : null
}
/** The first 14 hours of their answer, as little as the app needs. */
export function hoursOf(body: unknown) {
  const steps = (body as { properties?: { timeseries?: Step[] } } | null)?.properties?.timeseries
  return (Array.isArray(steps) ? steps : []).slice(0, 14).flatMap((s) => {
    const c = s?.data?.instant?.details?.air_temperature
    const sky = (s?.data?.next_1_hours ?? s?.data?.next_6_hours)?.summary?.symbol_code ?? ''
    return typeof c === 'number' && typeof s.time === 'string' ? [{ at: s.time, c: Math.round(c), sky: String(sky).slice(0, 40) }] : []
  })
}

export default async function handler(req: { method?: string; query?: Record<string, unknown> }, res: Res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'GET only' })
  const lat = coord(req.query?.lat, 90), lng = coord(req.query?.lng, 180)
  if (lat === null || lng === null) return res.status(400).json({ error: 'Missing or wrong place.' })
  try {
    const r = await fetch(`https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=${lat}&lon=${lng}`, {
      headers: { 'User-Agent': 'Haatmilao/1.0 https://haatmilao.vercel.app' },
      signal: AbortSignal.timeout(8_000),
    })
    const hours = r.ok ? hoursOf(await r.json()) : []
    if (!hours.length) throw new Error(String(r.status))
    res.setHeader('Cache-Control', 'public, max-age=1800, s-maxage=10800')
    return res.status(200).json({ hours })
  } catch {
    res.setHeader('Cache-Control', 'public, s-maxage=120') // not again at once for everybody
    return res.status(502).json({ error: 'No weather right now.' })
  }
}
