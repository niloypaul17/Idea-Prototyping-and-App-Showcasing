// The temperature at the top of Home. The place is where the phone is, when the person allowed that, rounded to about 11 km
// before it leaves the phone and never saved on a server; otherwise the city of the profile, or Dhaka. The numbers come from
// MET Norway through api/weather.ts. The place's name comes from our own list of towns, so no map service is asked.
import { DEFAULT_CENTER, distanceM } from './geo.ts'
import type { BdPlace } from './places.ts'
import type { LatLng } from '../types'

export type Hour = { at: string; c: number; sky: string }
export type Weather = { c: number; sky: string; town: string; exact: boolean }

/** About 11 km: enough for the weather, useless for finding somebody. */
export const roughly = (p: LatLng): LatLng => ({ lat: Math.round(p.lat * 10) / 10, lng: Math.round(p.lng * 10) / 10 })

/** The forecast of the hour it is now: the newest one that has begun. */
export function hourNow(hours: Hour[], now: number): Hour | null {
  const begun = hours.filter((h) => Date.parse(h.at) <= now + 60_000)
  const h = begun.at(-1) ?? hours[0]
  return h && Math.abs(Date.parse(h.at) - now) < 2 * 3_600_000 ? h : null
}

/** The nearest town of our list within 40 km, or '' (abroad, or at sea). */
export function townNear(p: LatLng, places: Pick<BdPlace, 'name' | 'kind' | 'lat' | 'lng'>[]): string {
  let best = '', far = 40_000
  for (const x of places) {
    const d = x.kind === 'spot' ? Infinity : distanceM(p, x)
    if (d < far) [best, far] = [x.name, d]
  }
  return best
}

export async function locationState(): Promise<PermissionState> {
  try {
    return (await navigator.permissions.query({ name: 'geolocation' })).state
  } catch {
    return 'prompt'
  }
}
const here = () =>
  new Promise<LatLng | null>((done) =>
    navigator.geolocation ? navigator.geolocation.getCurrentPosition((p) => done({ lat: p.coords.latitude, lng: p.coords.longitude }), () => done(null), { timeout: 10_000, maximumAge: 1_800_000 }) : done(null),
  )

const KEY = 'hm-kept:weather' // gone at sign-out, like all lists kept on the device (kept.ts)
type Kept = { at: number; spot: LatLng; town: string; exact: boolean; hours: Hour[] }
const show = (k: Kept): Weather | null => {
  const h = hourNow(k.hours, Date.now())
  return h && { c: h.c, sky: h.sky, town: k.town, exact: k.exact }
}

/** `places`: our list of towns. `ask`: the person tapped for it, so the phone may ask for the position now. Answers null when
 *  there is nothing to show. */
export async function weatherHere(places: BdPlace[], city: string | null | undefined, ask = false): Promise<Weather | null> {
  const mine = ask || (await locationState()) === 'granted' ? await here() : null
  const town = places.find((p) => p.name === city)
  const spot = roughly(mine ?? town ?? DEFAULT_CENTER)
  const name = mine ? townNear(mine, places) : (town?.name ?? 'Dhaka')
  let old: Kept | null = null
  try {
    old = JSON.parse(localStorage.getItem(KEY) ?? 'null')
  } catch {
    // nothing kept
  }
  if (old && old.spot.lat === spot.lat && old.spot.lng === spot.lng && Date.now() - old.at < 3_600_000) {
    const w = show({ ...old, town: name, exact: Boolean(mine) })
    if (w) return w
  }
  try {
    const r = await fetch(`/api/weather?lat=${spot.lat}&lng=${spot.lng}`)
    const { hours } = (await r.json()) as { hours?: Hour[] }
    if (!r.ok || !Array.isArray(hours)) return null
    const k = { at: Date.now(), spot, town: name, exact: Boolean(mine), hours }
    try {
      localStorage.setItem(KEY, JSON.stringify(k))
    } catch {
      // no room: asked again next time
    }
    return show(k)
  } catch {
    return null // no line, or no answer: the temperature is left out
  }
}
