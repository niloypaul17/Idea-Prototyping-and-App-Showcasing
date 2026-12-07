// My way stats, like a sports tracker: how far you went this week by walking, rickshaw or cycle,
// bus and car, km per day, and the CO2 you saved compared with making the same trips by car.
// Everything comes from your own saved trips (start and end point), so the distance is the
// straight line between them: the screen says "about".
import type { Trip } from '../types'

export type ModeGroup = 'walk' | 'ride' | 'bus' | 'car'

export const MODE_GROUP: Record<Trip['mode'], ModeGroup> = {
  walk: 'walk',
  rickshaw: 'ride',
  bike: 'ride',
  bus: 'bus',
  car: 'car',
}

// kg of CO2 per person per km (rounded UK government 2023 figures: average car, local bus)
const CAR_KG_KM = 0.17
const BUS_KG_KM = 0.1

const round1 = (n: number) => Math.round(n * 10) / 10

type TripPoints = Pick<Trip, 'from_lat' | 'from_lng' | 'to_lat' | 'to_lng'>

/** Straight-line km between the trip's start and end, one decimal. */
export function tripKm(t: TripPoints): number {
  const R = 6371
  const rad = (d: number) => (d * Math.PI) / 180
  const dLat = rad(t.to_lat - t.from_lat)
  const dLng = rad(t.to_lng - t.from_lng)
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(t.from_lat)) * Math.cos(rad(t.to_lat)) * Math.sin(dLng / 2) ** 2
  return round1(2 * R * Math.asin(Math.sqrt(a)))
}

export interface WeekStats {
  trips: number
  km: Record<ModeGroup, number>
  totalKm: number
  /** km on each of the last 7 days in Dhaka, oldest first, today last */
  perDay: number[]
  co2SavedKg: number
}

const dhakaDay = (d: Date) => d.toLocaleDateString('en-CA', { timeZone: 'Asia/Dhaka' })

/** The last 7 days (today included) of trips that have already started. */
export function summarize(trips: (TripPoints & Pick<Trip, 'mode' | 'leaves_at'>)[], now: Date = new Date()): WeekStats {
  const days = Array.from({ length: 7 }, (_, i) => dhakaDay(new Date(now.getTime() - (6 - i) * 86_400_000)))
  const km: Record<ModeGroup, number> = { walk: 0, ride: 0, bus: 0, car: 0 }
  const perDay = [0, 0, 0, 0, 0, 0, 0]
  let count = 0
  let saved = 0
  for (const t of trips) {
    const when = new Date(t.leaves_at)
    if (when > now) continue
    const day = days.indexOf(dhakaDay(when))
    if (day < 0) continue
    const d = tripKm(t)
    const group = MODE_GROUP[t.mode] ?? 'walk'
    km[group] += d
    perDay[day] += d
    count++
    saved += group === 'car' ? 0 : group === 'bus' ? d * (CAR_KG_KM - BUS_KG_KM) : d * CAR_KG_KM
  }
  for (const g of Object.keys(km) as ModeGroup[]) km[g] = round1(km[g])
  return {
    trips: count,
    km,
    totalKm: round1(km.walk + km.ride + km.bus + km.car),
    perDay: perDay.map(round1),
    co2SavedKg: round1(saved),
  }
}
