// Records a trip on this phone. It lives outside the screens, so it goes on while the person reads the chat or looks at
// another page of the app. Every position is written to the phone at once (IndexedDB): a closed tab loses nothing.
// Nothing is sent anywhere from here. A web app gets no positions while the screen is off or another app is open:
// the screen is kept awake (Wake Lock), and what is missing all the same shows as a gap (src/lib/trip.ts).
import { useSyncExternalStore } from 'react'
import { supabase } from './supabase'
import { build, metres, newRec, stats, step, type Ev, type Mode, type Part, type Rec, type Stat } from './trip'

/** One finished trip: on this phone only (`local`), or shared with the group (table tour_trips). */
export type Trip = { id: string; user_id: string; started_at: string; parts: Part[]; summary: Stat[]; local?: true }
type Row = { key: string; ev: Ev }
type Done = Trip & { key: string }

// ---------- the phone's own storage: 'log' = the trip being recorded, event by event; 'done' = finished trips ----------
function db<T>(stores: string[], mode: IDBTransactionMode, run: (tx: IDBTransaction) => IDBRequest | void): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('hm-trips', 1)
    open.onupgradeneeded = () => {
      open.result.createObjectStore('log', { autoIncrement: true }).createIndex('key', 'key')
      open.result.createObjectStore('done', { keyPath: 'id' }).createIndex('key', 'key')
    }
    open.onerror = () => reject(open.error)
    open.onsuccess = () => {
      const tx = open.result.transaction(stores, mode)
      const req = run(tx)
      tx.oncomplete = () => (open.result.close(), resolve(req?.result as T))
      tx.onabort = tx.onerror = () => (open.result.close(), reject(tx.error))
    }
  })
}
const forget = (tx: IDBTransaction, key: string) => {
  const cursor = tx.objectStore('log').index('key').openCursor(IDBKeyRange.only(key))
  cursor.onsuccess = () => {
    cursor.result?.delete()
    cursor.result?.continue()
  }
}
export const tripKey = (me: string, tour: string) => `${me}:${tour}`

/** The finished trips of this tour that are only on this phone, newest first. */
export const localTrips = async (key: string): Promise<Trip[]> =>
  (await db<Done[]>(['done'], 'readonly', (tx) => tx.objectStore('done').index('key').getAll(key))).sort((a, b) => b.started_at.localeCompare(a.started_at))
export const deleteLocalTrip = (id: string) => db<void>(['done'], 'readwrite', (tx) => void tx.objectStore('done').delete(id))
/** For "Delete my account": nothing of the trips stays on this phone. */
export const forgetAllTrips = () => void indexedDB.deleteDatabase('hm-trips')

// ---------- what the screens see ----------
export type Live = {
  key: string
  rec: Rec
  metres: number
  seconds: number
  /** metres per second now, or null while it is not known */
  speed: number | null
  problem: '' | 'denied' | 'signal' | 'storage'
}
let live: Live | null = null
const watchers = new Set<() => void>()
function tell(next: Partial<Live> = {}) {
  if (live) {
    const s = stats(live.rec.parts)
    live = { ...live, metres: s.metres, seconds: s.seconds, ...next }
  }
  watchers.forEach((w) => w())
}
export const useLiveTrip = () =>
  useSyncExternalStore(
    (w) => (watchers.add(w), () => watchers.delete(w)),
    () => live,
  )

async function add(ev: Ev) {
  if (!live) return
  const key = live.key
  step(live.rec, ev)
  try {
    await db(['log'], 'readwrite', (tx) => void tx.objectStore('log').add({ key, ev } satisfies Row))
  } catch {
    tell({ problem: 'storage' }) // full or private mode: it goes on, but only as long as the tab is open
  }
}

// ---------- the phone's position and the screen ----------
let watch: number | null = null
let lock: WakeLockSentinel | null = null
const keepAwake = async () => {
  if (watch === null || document.visibilityState !== 'visible') return
  lock = await navigator.wakeLock?.request('screen').catch(() => null)
  if (watch === null) void lock?.release().catch(() => {}) // stopped while we were asking
}
function listen() {
  if (watch !== null) return
  watch = navigator.geolocation.watchPosition(
    ({ coords }) => {
      if (!live) return
      const before = live.rec.parts.at(-1)?.p.at(-1)
      void add({ t: Date.now(), lat: coords.latitude, lng: coords.longitude, acc: coords.accuracy })
      const now = live.rec.parts.at(-1)?.p.at(-1)
      const own = before && now && now !== before && now[2] > before[2] ? metres(before, now) / (now[2] - before[2]) : 0
      const speed = coords.speed ?? own
      tell({ speed: Number.isFinite(speed) ? speed : null, problem: live.problem === 'storage' ? 'storage' : '' })
    },
    (e) => {
      if (e.code !== e.PERMISSION_DENIED) return tell({ problem: 'signal', speed: null })
      pauseTrip()
      tell({ problem: 'denied' })
    },
    { enableHighAccuracy: true, maximumAge: 0, timeout: 30_000 },
  )
  void keepAwake()
  document.addEventListener('visibilitychange', keepAwake) // the phone lets go of the lock when the app is left
}
function rest() {
  if (watch !== null) navigator.geolocation.clearWatch(watch)
  watch = null
  document.removeEventListener('visibilitychange', keepAwake)
  void lock?.release().catch(() => {})
  lock = null
}
// signed out: stop listening. What was recorded waits for this person.
supabase.auth.onAuthStateChange((event) => {
  if (event !== 'SIGNED_OUT' || !live) return
  rest()
  live = null
  tell()
})

/** Open the tour's map: a trip that was cut off (closed tab, empty battery) is still there, paused. */
export async function openTrip(key: string) {
  if (live?.rec.on || live?.key === key) return
  const rows = await db<Row[]>(['log'], 'readonly', (tx) => tx.objectStore('log').index('key').getAll(key)).catch(() => [])
  if ((live as Live | null)?.rec.on) return
  live = rows.length ? { key, rec: build(rows.map((r) => r.ev)), metres: 0, seconds: 0, speed: null, problem: '' } : null
  if (live?.rec.on) await add({ t: Date.now(), pause: true })
  tell()
}
/** Start, change the way of travelling, or go on after a pause. */
export function goTrip(key: string, mode: Mode) {
  const t = Date.now()
  if (live?.key !== key) live = { key, rec: newRec(t), metres: 0, seconds: 0, speed: null, problem: '' }
  void add({ t, mode })
  listen()
  tell({ problem: '' })
}
export function pauseTrip() {
  rest()
  void add({ t: Date.now(), pause: true })
  tell({ speed: null })
}
/** Stop: the trip moves to the finished ones on this phone. Null when there was nothing to keep. */
export async function stopTrip(me: string): Promise<Trip | null> {
  rest()
  if (!live) return null
  const { key, rec } = live
  const parts = rec.parts.filter((p) => p.p.length > 1)
  const trip: Done | null = parts.length && stats(parts).metres > 0
    ? { key, id: crypto.randomUUID(), user_id: me, started_at: new Date(rec.start).toISOString(), parts, summary: stats(parts).by, local: true }
    : null
  Object.assign(rec, { on: false })
  await db(['log', 'done'], 'readwrite', (tx) => {
    if (trip) tx.objectStore('done').put(trip)
    forget(tx, key)
  })
  live = null
  tell()
  return trip
}
