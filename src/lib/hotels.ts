// Hotels around a place, for the Stay map (/stay). Real places come from OpenStreetMap through the free
// Overpass service; nothing here invents prices or offers (no free service gives live ones). Booking
// buttons are search links on other sites with the town or hotel, the dates and the guests filled in.
// Pure functions (no Supabase, no browser), so they are tested in tests/hotels.test.ts.
import { kmBetween } from './hotelPrices.ts'

export type Bounds = { south: number; west: number; north: number; east: number }
export type Hotel = {
  id: string
  name: string
  lat: number
  lng: number
  kind: string // hotel, guest house, hostel, resort, motel, apartment, chalet
  stars?: number
  phone?: string
  website?: string
  address?: string
  amenities: string[]
  email?: string
  hours?: string // OpenStreetMap opening_hours, as written
  rooms?: number
}

const KINDS: Record<string, string> = {
  hotel: 'Hotel',
  guest_house: 'Guest house',
  hostel: 'Hostel',
  resort: 'Resort',
  motel: 'Motel',
  apartment: 'Apartment',
  chalet: 'Cabin',
}

/** The Overpass question: every lodging place with a name inside the box (capped, so the answer stays small). */
export function overpassQuery(b: Bounds, limit = 300) {
  const box = `${b.south.toFixed(4)},${b.west.toFixed(4)},${b.north.toFixed(4)},${b.east.toFixed(4)}`
  return `[out:json][timeout:20];nwr["tourism"~"^(${Object.keys(KINDS).join('|')})$"]["name"](${box});out tags center ${limit};`
}

type OsmEl = { type: string; id: number; lat?: number; lon?: number; center?: { lat: number; lon: number }; tags?: Record<string, string> }

const clean = (v: string | undefined, max: number) => {
  const t = (v ?? '').replace(/\s+/g, ' ').trim()
  return t ? t.slice(0, max) : undefined
}
const safeUrl = (v: string | undefined) => {
  const t = clean(v, 200)
  if (!t) return undefined
  const u = /^https?:\/\//i.test(t) ? t : `https://${t}`
  return /^https?:\/\/[^\s]+\.[^\s]+$/i.test(u) ? u : undefined
}

const amenitiesOf = (t: Record<string, string>) =>
  [
    t.internet_access === 'wlan' || t.internet_access === 'yes' ? 'Wi-Fi' : '',
    t.air_conditioning === 'yes' ? 'Air conditioning' : '',
    t.swimming_pool === 'yes' ? 'Pool' : '',
    t.breakfast === 'yes' ? 'Breakfast' : '',
    t.restaurant === 'yes' ? 'Restaurant' : '',
    t.parking === 'yes' ? 'Parking' : '',
  ].filter(Boolean)
const extrasOf = (t: Record<string, string>) => {
  const rooms = Number.parseInt(t.rooms ?? '', 10)
  const email = clean(t.email ?? t['contact:email'], 80)
  return {
    email: email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : undefined,
    hours: clean(t.opening_hours, 80),
    rooms: rooms > 0 && rooms < 5000 ? rooms : undefined,
  }
}

export function parseHotels(json: unknown): Hotel[] {
  const els = ((json as { elements?: OsmEl[] })?.elements ?? []) as OsmEl[]
  const out: Hotel[] = []
  const seen = new Set<string>()
  for (const e of els) {
    const t = e.tags ?? {}
    const lat = e.lat ?? e.center?.lat
    const lng = e.lon ?? e.center?.lon
    const name = clean(t.name, 80)
    if (!name || typeof lat !== 'number' || typeof lng !== 'number') continue
    const key = `${name.toLowerCase()}|${lat.toFixed(3)}|${lng.toFixed(3)}`
    if (seen.has(key)) continue
    seen.add(key)
    const stars = Number.parseInt(t.stars ?? '', 10)
    const amenities = amenitiesOf(t)
    const address = clean([t['addr:housenumber'], t['addr:street'], t['addr:city'] ?? t['addr:suburb']].filter(Boolean).join(', '), 120)
    out.push({
      id: `${e.type}${e.id}`,
      name,
      lat,
      lng,
      kind: KINDS[t.tourism ?? ''] ?? 'Hotel',
      stars: stars >= 1 && stars <= 5 ? stars : undefined,
      phone: clean(t.phone ?? t['contact:phone'], 30),
      website: safeUrl(t.website ?? t['contact:website']),
      address,
      amenities,
      ...extrasOf(t),
    })
  }
  return out
}

/** Nominatim search results ("hotel" / "guest house" inside a box) as hotels: the backup when Overpass is down. */
export function parseNominatim(rows: unknown): Hotel[] {
  const out: Hotel[] = []
  const seen = new Set<string>()
  for (const r of (Array.isArray(rows) ? rows : []) as { osm_type?: string; osm_id?: number; lat?: string; lon?: string; name?: string; type?: string; extratags?: Record<string, string> }[]) {
    const lat = Number(r.lat)
    const lng = Number(r.lon)
    const name = clean(r.name, 80)
    if (!name || !Number.isFinite(lat) || !Number.isFinite(lng) || !(r.type && r.type in KINDS)) continue
    const key = `${name.toLowerCase()}|${lat.toFixed(3)}|${lng.toFixed(3)}`
    if (seen.has(key)) continue
    seen.add(key)
    const t = r.extratags ?? {}
    const stars = Number.parseInt(t.stars ?? '', 10)
    out.push({
      id: `${r.osm_type ?? 'n'}${r.osm_id ?? out.length}`,
      name,
      lat,
      lng,
      kind: KINDS[r.type],
      stars: stars >= 1 && stars <= 5 ? stars : undefined,
      phone: clean(t.phone ?? t['contact:phone'], 30),
      website: safeUrl(t.website ?? t['contact:website']),
      amenities: amenitiesOf(t),
      ...extrasOf(t),
    })
  }
  return out
}

// ---------- booking links ----------
export type Stay = { checkin: string; checkout: string; guests: number }
// Agoda and Trip.com only fill in a town when given their own number for it (read from their city pages, 22 Dec 2026)
const TOWNS = [
  { name: 'Dhaka', lat: 23.78, lng: 90.4, agoda: '1390', trip: '733' },
  { name: "Cox's Bazar", lat: 21.43, lng: 91.98, agoda: '671817', trip: '5148' },
  { name: 'Sylhet', lat: 24.9, lng: 91.87, agoda: '513022', trip: '6570' },
  { name: 'Chittagong', lat: 22.35, lng: 91.82, agoda: '512855', trip: '1357' },
  { name: 'Sreemangal', lat: 24.31, lng: 91.73, trip: '90680' },
  { name: 'Khulna', lat: 22.82, lng: 89.55, agoda: '513017', trip: '86219' },
  { name: 'Rajshahi', lat: 24.37, lng: 88.6, agoda: '671813' },
  { name: 'Rangpur', lat: 25.74, lng: 89.25, agoda: '671814' },
  { name: 'Bandarban', lat: 22.2, lng: 92.22, agoda: '713201' },
  { name: 'Kuakata', lat: 21.82, lng: 90.12, agoda: '732503' },
]

// Google Hotels keeps the dates in a small binary code (a protobuf) in the link: year, month, day of both days
const googleDates = (s: Stay) => {
  const day = (d: string) => {
    const [y, m, n] = d.split('-').map(Number)
    return [10, 7, 8, (y & 127) | 128, y >> 7, 16, m, 24, n]
  }
  const [a, b] = [day(s.checkin), day(s.checkout)]
  b[0] = 18 // the second field: check out
  const code = [8, 0, 26, 26, 18, 24, 18, 18, ...a, ...b, 50, 2, 8, 0, 42, 7, 10, 5, 58, 3, ...[...'BDT'].map((c) => c.charCodeAt(0))]
  return btoa(String.fromCharCode(...code)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

/** Links to other sites, dates filled in. Google Hotels opens around this hotel (its name
 *  alone finds nothing on phones). The others open its town (Booking.com finds
 *  nothing when a hotel name is added), and a site we cannot fill in is left out. */
export function bookingLinks(h: Hotel, area: string, s: Stay) {
  const town = TOWNS.find((t) => kmBetween(t, h) <= 30)
  const where = town?.name ?? area
  const link = (site: string, base: string, params: Record<string, string>) => ({ site, url: `${base}?${new URLSearchParams(params)}` })
  const guests = String(s.guests)
  return [
    link('Google Hotels', 'https://www.google.com/travel/search', { q: `hotels near ${h.name} ${where}`.trim(), ts: googleDates(s) }),
    ...(where ? [link('Booking.com', 'https://www.booking.com/searchresults.html', { ss: where, checkin: s.checkin, checkout: s.checkout, group_adults: guests, no_rooms: '1', order: 'price' })] : []),
    ...(town?.agoda ? [link('Agoda', 'https://www.agoda.com/search', { city: town.agoda, checkIn: s.checkin, checkOut: s.checkout, rooms: '1', adults: guests, children: '0' })] : []),
    ...(town?.trip ? [link('Trip.com', 'https://www.trip.com/hotels/list', { cityId: town.trip, cityName: town.name, checkin: s.checkin, checkout: s.checkout, crn: '1', adult: guests })] : []),
  ]
}

/** Where guests write reviews. OpenStreetMap has none, so we never show a rating we do not have: these open other sites. */
export function reviewLinks(h: Hotel, area: string) {
  const text = encodeURIComponent(`${h.name} ${area}`.trim())
  return [
    { site: 'Google Maps', url: `https://www.google.com/maps/search/?api=1&query=${text}` },
    { site: 'Tripadvisor', url: `https://www.tripadvisor.com/Search?q=${text}` },
  ]
}

// ---------- Haatmilao picks (a plain ranking, no AI call, no invented prices) ----------
const metres = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => {
  const r = (d: number) => (d * Math.PI) / 180
  const h = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - a.lng) / 2) ** 2
  return 12_742_000 * Math.asin(Math.sqrt(h))
}

/** Best first. budget: a saver prefers simple places (hostel, guest house); otherwise stars, comforts and a close spot win. */
/** Price side, only when the data says so: 'comfort' (3+ stars, a resort or 2+ comforts listed), 'saver' (1-2 stars, or a
 *  hostel, guest house or motel), otherwise 'unknown': OpenStreetMap has no rating for it, so we do not guess. */
export type Tier = 'saver' | 'comfort' | 'unknown'
export const tierOf = (h: Hotel): Tier => {
  if ((h.stars ?? 0) >= 3 || h.kind === 'Resort' || h.amenities.length >= 2) return 'comfort'
  if ((h.stars ?? 9) <= 2 || h.kind === 'Hostel' || h.kind === 'Guest house' || h.kind === 'Motel') return 'saver'
  return 'unknown'
}

export function rankHotels(list: Hotel[], centre: { lat: number; lng: number }, budget: 'saver' | 'comfort') {
  const score = (h: Hotel) => {
    const near = Math.max(0, 1 - metres(h, centre) / 3000) * 3
    const cheapKind = h.kind === 'Hostel' || h.kind === 'Guest house' || h.kind === 'Motel' ? 2 : 0
    const stars = (h.stars ?? 2.5) * (budget === 'comfort' ? 1 : -0.4)
    return near + stars + (budget === 'saver' ? cheapKind : 0) + h.amenities.length * 0.4 + (h.phone || h.website ? 0.5 : 0)
  }
  return [...list].sort((a, b) => score(b) - score(a))
}

// ---------- cache (24 h) so the free service is asked once per area ----------
export const cacheKey = (b: Bounds) => `hm-hotels:${[b.south, b.west, b.north, b.east].map((n) => n.toFixed(2)).join(',')}`

/** Ask our own /api/hotels (it asks OpenStreetMap for us). Throws a readable error. */
export async function fetchHotels(area: Bounds, signal?: AbortSignal): Promise<Hotel[]> {
  // snap the box to a 0.02 degree grid (about 2 km): the same town asks the same question, so the CDN and the
  // phone's cache answer repeats and the free OpenStreetMap services are asked once a day per area
  const g = 0.02
  const b: Bounds = { south: Math.floor(area.south / g) * g, west: Math.floor(area.west / g) * g, north: Math.ceil(area.north / g) * g, east: Math.ceil(area.east / g) * g }
  const key = cacheKey(b)
  try {
    const hit = JSON.parse(localStorage.getItem(key) ?? 'null') as { at: number; hotels: Hotel[] } | null
    if (hit && Date.now() - hit.at < 86_400_000) return hit.hotels
  } catch {
    /* no cache */
  }
  const qs = new URLSearchParams(Object.entries(b).map(([k, v]) => [k, v.toFixed(2)]))
  const res = await fetch(`/api/hotels?${qs}`, { signal }) // GET, so Vercel's CDN can cache the answer
  const body = (await res.json().catch(() => ({}))) as { hotels?: Hotel[]; error?: string; source?: string }
  const hotels = body.hotels
  if (!hotels || (!res.ok && hotels.length === 0)) throw new Error(body.error ?? 'The hotel list is busy right now. Try again in a minute.')
  try {
    localStorage.setItem(key, JSON.stringify({ at: Date.now(), hotels }))
  } catch {
    /* storage full */
  }
  return hotels
}
