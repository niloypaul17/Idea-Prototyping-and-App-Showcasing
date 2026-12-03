// Relay Chain planner: hand an item from commuter to commuter, each already going part of the way.
//
// Input: a pickup point, a drop-off point, and the trips people in the circle are making
// (start, end, departure time, speed). Output: the best chain of up to 3 carriers, with where and
// when each one picks up and hands over, or null if no chain works.
//
// How it searches (depth-first, small inputs: a circle has tens of trips, at most 3 hops):
//   - a carrier can take the item at point X if their route passes within `radiusM` of X, and they
//     pass X after the item is there (but not too long after: `maxWaitMin`);
//   - they either carry it all the way (their route also passes the drop-off, further along), or
//     hand it over at their trip's end, or where another person's trip starts on their route;
//   - one person is never two hops; the best chain has the fewest hops, then the earliest arrival.
// Used by the relay-plan Edge Function (server side, so other people's trips stay private) and
// tested in tests/relay.test.ts.

export type Pt = { lat: number; lng: number }

export type TripIn = {
  id: string
  userId: string
  name: string
  from: Pt
  to: Pt
  fromLabel: string
  toLabel: string
  departMin: number // minutes after midnight
  speed: number // metres per minute
}

export type Hop = {
  tripId: string
  userId: string
  name: string
  pickup: Pt
  pickupLabel: string
  drop: Pt
  dropLabel: string
  pickupMin: number
  dropMin: number
}

export type Plan = { hops: Hop[]; arriveMin: number }

export type PlanOptions = {
  nowMin: number // when the item is ready at the pickup (minutes after midnight)
  radiusM?: number // how far from a route a point may be (default 600 m)
  maxWaitMin?: number // longest wait at a hand-over (default 120 min)
  maxFirstWaitMin?: number // longest wait for the first carrier (default 360 min)
  maxHops?: number // default 3
  startLabel?: string
  endLabel?: string
}

// Distance of P from the straight route A -> B, and how far along the route its closest point is.
// Flat-earth maths around A is accurate enough at city scale (same as route_fit in the database).
export function routeFit(a: Pt, b: Pt, p: Pt): { offM: number; alongM: number } {
  const kLat = 110540
  const kLng = 111320 * Math.cos((a.lat * Math.PI) / 180)
  const bx = (b.lng - a.lng) * kLng
  const by = (b.lat - a.lat) * kLat
  const px = (p.lng - a.lng) * kLng
  const py = (p.lat - a.lat) * kLat
  const len2 = bx * bx + by * by
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, (px * bx + py * by) / len2))
  return { offM: Math.hypot(px - t * bx, py - t * by), alongM: t * Math.sqrt(len2) }
}

export function planRelay(start: Pt, end: Pt, trips: TripIn[], opts: PlanOptions): Plan | null {
  const radius = opts.radiusM ?? 600
  const maxWait = opts.maxWaitMin ?? 120
  const maxFirstWait = opts.maxFirstWaitMin ?? 360
  const maxHops = opts.maxHops ?? 3
  const endLabel = opts.endLabel ?? 'Drop-off'
  let best: Plan | null = null

  const fit = (t: TripIn, p: Pt) => routeFit(t.from, t.to, p)
  const timeAt = (t: TripIn, alongM: number) => t.departMin + alongM / t.speed
  const isBetter = (p: Plan) =>
    !best ||
    p.hops.length < best.hops.length ||
    (p.hops.length === best.hops.length && p.arriveMin < best.arriveMin)

  // The item is at `point` (called `label`) from `readyMin`; `hops` so far; `used` = people already in.
  function extend(point: Pt, label: string, readyMin: number, hops: Hop[], used: Set<string>) {
    if (hops.length >= maxHops) return
    for (const t of trips) {
      if (used.has(t.userId)) continue
      const atPickup = fit(t, point)
      if (atPickup.offM > radius) continue
      const pickupMin = timeAt(t, atPickup.alongM)
      if (pickupMin < readyMin) continue // they pass before the item is there
      if (pickupMin - readyMin > (hops.length === 0 ? maxFirstWait : maxWait)) continue

      const hop = (drop: Pt, dropLabel: string, alongM: number): Hop => ({
        tripId: t.id,
        userId: t.userId,
        name: t.name,
        pickup: point,
        pickupLabel: label,
        drop,
        dropLabel,
        pickupMin,
        dropMin: timeAt(t, alongM),
      })

      // 1) carry it all the way to the drop-off
      const atEnd = fit(t, end)
      if (atEnd.offM <= radius && atEnd.alongM > atPickup.alongM) {
        const last = hop(end, endLabel, atEnd.alongM)
        const plan = { hops: [...hops, last], arriveMin: last.dropMin }
        if (isBetter(plan)) best = plan
        continue // carrying further only adds hops
      }

      const next = new Set(used).add(t.userId)
      // 2) hand over where this trip ends
      const tripLen = fit(t, t.to).alongM
      if (tripLen > atPickup.alongM) {
        const h = hop(t.to, t.toLabel, tripLen)
        extend(t.to, t.toLabel, h.dropMin, [...hops, h], next)
      }
      // 3) hand over where someone else's trip starts on this route
      for (const u of trips) {
        if (u.userId === t.userId || used.has(u.userId)) continue
        const atStart = fit(t, u.from)
        if (atStart.offM > radius || atStart.alongM <= atPickup.alongM) continue
        const h = hop(u.from, u.fromLabel, atStart.alongM)
        extend(u.from, u.fromLabel, h.dropMin, [...hops, h], next)
      }
    }
  }

  extend(start, opts.startLabel ?? 'Pickup', opts.nowMin, [], new Set())
  return best
}
