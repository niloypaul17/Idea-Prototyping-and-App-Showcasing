// Live hotel prices for the Stay page. They come from Xotelo (free, no key; built on TripAdvisor data) through
// api/prices.ts. OpenStreetMap and TripAdvisor name hotels differently, so matching needs name AND distance:
// showing no price is better than showing another hotel's price.
export type ListedHotel = { key: string; name: string; lat: number; lng: number }
export type Offer = { site: string; usd: number }
export type Prices = { matched: string; offers: Offer[]; bdt: number | null }

// TripAdvisor's city numbers, each checked against the list service
export const CITIES = [
  { key: 'g293936', lat: 23.78, lng: 90.4 }, // Dhaka
  { key: 'g667467', lat: 21.43, lng: 91.98 }, // Cox's Bazar
  { key: 'g667997', lat: 24.9, lng: 91.87 }, // Sylhet
  { key: 'g319837', lat: 22.35, lng: 91.82 }, // Chattogram
  { key: 'g3746420', lat: 24.31, lng: 91.73 }, // Sreemangal
]

export function kmBetween(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const x = (b.lng - a.lng) * Math.cos(((a.lat + b.lat) * Math.PI) / 360)
  return Math.hypot(x, b.lat - a.lat) * 111.32
}

export const cityFor = (at: { lat: number; lng: number }) => CITIES.find((c) => kmBetween(at, c) <= 30)

// words that say what kind of place it is, not which one
const COMMON = new Set('hotel hotels resort resorts the ltd limited by and guest house inn residence suites dhaka sylhet chittagong chattogram coxs cox bazar sreemangal'.split(' '))
export const nameWords = (name: string) =>
  name.toLowerCase().replace(/['’]/g, '').split(/[^a-z0-9]+/).filter((w) => w && !COMMON.has(w))

export function matchHotel(name: string, at: { lat: number; lng: number }, list: ListedHotel[]) {
  const mine = new Set(nameWords(name))
  if (!mine.size) return null
  let best: { hotel: ListedHotel; score: number } | null = null
  for (const hotel of list) {
    const theirs = new Set(nameWords(hotel.name))
    const shared = [...mine].filter((w) => theirs.has(w)).length
    const score = shared / Math.max(mine.size, theirs.size)
    const km = kmBetween(at, hotel)
    // near and mostly the same name, or a little further with exactly the same name
    if (!((km <= 0.5 && score >= 0.6) || (km <= 2 && score === 1))) continue
    if (!best || score > best.score) best = { hotel, score }
  }
  return best?.hotel ?? null
}
