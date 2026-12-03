// Spare Minutes: "I have 15 minutes here" -> the open asks I can walk to, do, and walk back from
// in that time. Pure functions, unit-tested in tests/spare.test.ts.
import { distanceM } from './geo.ts'

export const SPARE_CHOICES = [5, 10, 15, 30] as const
const WALK_M_PER_MIN = 80
const RIGHT_HERE_M = 150 // even with no time to walk, things this close still fit

export type SparePost = {
  id: string
  author_id: string
  type: 'ask' | 'offer'
  status: 'open' | 'matched' | 'done' | 'cancelled'
  minutes: number
  approx_lat: number
  approx_lng: number
}

// How far I can go: the minutes left after the task, half to get there and half to come back.
export function reachMeters(spare: number, taskMinutes: number) {
  return Math.max(RIGHT_HERE_M, Math.round(((spare - taskMinutes) / 2) * WALK_M_PER_MIN))
}

// Open asks by other people that fit the time and the walk, nearest first.
export function fitSpareMinutes<T extends SparePost>(
  posts: T[],
  here: { lat: number; lng: number },
  spare: number,
  me: string,
): { post: T; distance: number }[] {
  return posts
    .filter(
      (p) => p.status === 'open' && p.type === 'ask' && p.author_id !== me && p.minutes <= spare,
    )
    .map((post) => ({
      post,
      distance: distanceM(here, { lat: post.approx_lat, lng: post.approx_lng }),
    }))
    .filter(({ post, distance }) => distance <= reachMeters(spare, post.minutes))
    .sort((a, b) => a.distance - b.distance)
}
