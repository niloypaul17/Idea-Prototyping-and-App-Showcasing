// The map of a tour (parties and other events keep the simple map in TourMap.tsx). It shows the plan (place, stops,
// check-ins), records a trip on this phone (src/lib/tripRecorder.ts), and shows finished trips: the line in the colour of
// how each part was travelled, a 3D replay, the numbers, a picture to share, and "Share with the group".
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import type { GeoJSONSource, Map as GlMap, Marker } from 'maplibre-gl'
import { Bike, Bus, Car, CarTaxiFront, CirclePlay, Footprints, Image, Pause, Play, Repeat2, Sailboat, Send, Square, SquarePen, TrainFront, Trash2, Zap, type LucideIcon } from 'lucide-react'
import { useLocation, useNavigate } from 'react-router'
import { firstName, MAP_STYLE, maplibregl } from '../../lib/mapLibre'
import { supabase, errorText } from '../../lib/supabase'
import { hideEnds, MODES, modeOf, simplify, stats, upTo, visited, type Mode, type Part } from '../../lib/trip'
import { deleteLocalTrip, goTrip, localTrips, openTrip, pauseTrip, stopTrip, tripKey, useLiveTrip, type Trip } from '../../lib/tripRecorder'
import { locale, num, t as tr } from '../../lib/i18n'
import { sharePicture } from '../../lib/sharePicture'
import { useMedia } from '../../hooks/useMedia'
import { ShareAfter } from '../ShareAfter'
import { Button, Card, Notice } from '../ui'
import type { Tour } from '../../types'
import { DEST_HTML } from './TourMap'
import './trip.css'

type Spot = { name: string; lat: number; lng: number }
type Stop = Spot & { id: string }

const ICONS: Partial<Record<Mode, LucideIcon>> = { walk: Footprints, run: Zap, cycle: Bike, cng: CarTaxiFront, bus: Bus, car: Car, train: TrainFront, boat: Sailboat }
function ModeIcon({ mode, size = 18 }: { mode: Mode; size?: number }) {
  const Icon = ICONS[mode]
  if (Icon) return <Icon size={size} strokeWidth={1.9} aria-hidden />
  // a rickshaw, drawn like the other icons: the hood, the seat, the bar to the front wheel
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <circle cx="7" cy="17.5" r="3.5" /><circle cx="19" cy="18" r="3" /><path d="M3 12h9V8a5 5 0 0 0-9 0zM12 12l1.5 5.5h-3M13.5 17.5 17 10h-2.5M17 10l2 8" />
    </svg>
  )
}

const km = (m: number, digits = m < 99_500 ? 1 : 0) => tr('{v} km', { v: num((m / 1000).toFixed(digits)) })
const time = (s: number) => {
  const min = Math.max(1, Math.round(s / 60))
  return min < 60 ? tr('{n} min', { n: min }) : tr('{h} h {m} min', { h: Math.floor(min / 60), m: min % 60 })
}
const watchTime = (s: number) => num(`${s >= 3600 ? `${Math.floor(s / 3600)}:` : ''}${String(Math.floor(s / 60) % 60).padStart(s >= 3600 ? 2 : 1, '0')}:${String(s % 60).padStart(2, '0')}`)
const total = (trip: Trip) => trip.summary.reduce((n, s) => ({ metres: n.metres + s.metres, seconds: n.seconds + s.seconds }), { metres: 0, seconds: 0 })
const dayOf = (trip: Trip) => new Date(trip.started_at).toLocaleDateString(locale(), { day: 'numeric', month: 'short', year: 'numeric' })

const lines = (parts: Part[]) => ({
  type: 'FeatureCollection' as const,
  features: parts.filter((p) => p.p.length > 1).map((p) => ({
    type: 'Feature' as const,
    properties: { color: modeOf(p.m).color },
    geometry: { type: 'LineString' as const, coordinates: p.p.map((x) => [x[0], x[1]]) },
  })),
})
const boundsOf = (points: { lat: number; lng: number }[]) =>
  points.reduce((b, x) => b.extend([x.lng, x.lat]), new maplibregl.LngLatBounds())
const spotsOf = (parts: Part[]) => parts.flatMap((p) => p.p.map((x) => ({ lng: x[0], lat: x[1] })))

function pin(className: string, text: string, label: string) {
  const el = document.createElement('div')
  el.setAttribute('role', 'img')
  el.setAttribute('aria-label', label)
  el.title = label
  const inner = el.appendChild(document.createElement('span'))
  inner.className = className
  if (className === 'map-dest') el.innerHTML = DEST_HTML
  else inner.textContent = text
  return el
}

export default function TripMap({ tour, me, names, dest, stops, here, reached, children }: {
  tour: Tour
  me: string
  names: Record<string, string>
  dest: Spot | null
  stops: Stop[]
  /** the newest check-ins, with who it was */
  here: Spot[]
  reached: Set<string | null>
  /** the line under the map: the place, the days, the stops */
  children: ReactNode
}) {
  const navigate = useNavigate()
  const loc = useLocation()
  const key = tripKey(me, tour.id)
  const all = useLiveTrip()
  const live = all?.key === key ? all : null
  const elsewhere = Boolean(all && all.key !== key && all.rec.on)
  const calm = useMedia('(prefers-reduced-motion: reduce)')

  const [trips, setTrips] = useState<Trip[]>([])
  const [openId, setOpenId] = useState<string | null>(null)
  const [mode, setMode] = useState<Mode>('walk')
  const [changing, setChanging] = useState(false)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const [sure, setSure] = useState('')
  const [hide, setHide] = useState(true)
  const [playing, setPlaying] = useState(false)
  const [ready, setReady] = useState(false)
  const [offline, setOffline] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const map = useRef<GlMap | null>(null)
  const frame = useRef(0)
  const open = trips.find((x) => x.id === openId) ?? null
  const drawn = useMemo(() => (open ? simplify(open.parts) : []), [open])

  async function load() {
    const [mine, shared] = await Promise.all([
      localTrips(key).catch(() => []),
      supabase.from('tour_trips').select('id, user_id, started_at, parts, summary').eq('tour_id', tour.id).order('started_at', { ascending: false }).limit(60),
    ])
    if (shared.error) setError(errorText(shared.error))
    setTrips([...mine, ...((shared.data ?? []) as Trip[])])
  }
  useEffect(() => {
    void openTrip(key)
    void load()
  }, [key]) // eslint-disable-line react-hooks/exhaustive-deps

  // ---------- the map is made once ----------
  useEffect(() => {
    const m = new maplibregl.Map({ container: box.current!, style: MAP_STYLE, center: [90.35, 23.7], zoom: 5.6, maxPitch: 75, attributionControl: false })
    map.current = m
    m.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-right')
    m.addControl(new maplibregl.FullscreenControl(), 'top-right')
    m.on('load', () => {
      const data = lines([])
      for (const id of ['plan', 'whole', 'trip']) m.addSource(id, { type: 'geojson', data })
      const names = firstName(m) // under the names of places, so they stay readable
      const round = { 'line-cap': 'round', 'line-join': 'round' } as const
      m.addLayer({ id: 'plan', type: 'line', source: 'plan', layout: round, paint: { 'line-color': '#0b6b66', 'line-width': 3, 'line-dasharray': [0.1, 2.4] } }, names)
      m.addLayer({ id: 'whole', type: 'line', source: 'whole', layout: round, paint: { 'line-color': '#7c786f', 'line-width': 4, 'line-opacity': 0.45 } }, names)
      m.addLayer({ id: 'trip-rim', type: 'line', source: 'trip', layout: round, paint: { 'line-color': '#ffffff', 'line-width': 9 } }, names)
      m.addLayer({ id: 'trip', type: 'line', source: 'trip', layout: round, paint: { 'line-color': ['get', 'color'], 'line-width': 5 } }, names)
      setReady(true)
    })
    m.on('error', () => !m.isStyleLoaded() && setOffline(true))
    // touching the map ends the replay: the person wants to look for themselves
    const hold = () => stopReplay()
    for (const e of ['mousedown', 'touchstart', 'wheel'] as const) m.on(e, hold)
    return () => {
      cancelAnimationFrame(frame.current)
      m.remove()
      map.current = null
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const put = (id: 'plan' | 'whole' | 'trip', parts: Part[]) => (map.current?.getSource(id) as GeoJSONSource | undefined)?.setData(lines(parts))
  const fit = (points: { lat: number; lng: number }[], pitch = 0) => {
    if (!points.length || !map.current) return
    map.current.fitBounds(boundsOf(points), { padding: 46, maxZoom: 15.5, pitch, bearing: 0, duration: calm ? 0 : 900 })
  }

  // the plan: the stops in order, then the place
  const plan = useMemo(() => [...stops, ...(dest ? [dest] : [])], [stops, dest])
  useEffect(() => {
    const m = map.current
    if (!m || !ready) return
    put('plan', [{ m: 'walk', p: plan.map((x) => [x.lng, x.lat, 0]) }])
    const marks = [
      ...stops.map((s, i) => new maplibregl.Marker({ element: pin(`map-stop${reached.has(s.id) ? ' is-reached' : ''}`, String(i + 1), s.name) }).setLngLat([s.lng, s.lat])),
      ...here.map((s) => new maplibregl.Marker({ element: pin('trip-here', '', s.name) }).setLngLat([s.lng, s.lat])),
      ...(dest ? [new maplibregl.Marker({ element: pin('map-dest', '', dest.name), anchor: 'bottom', offset: [0, -6] }).setLngLat([dest.lng, dest.lat])] : []),
    ]
    marks.forEach((x) => x.addTo(m))
    return () => marks.forEach((x) => x.remove())
  }, [ready, plan, stops, dest, here, reached])
  useEffect(() => {
    if (ready && !open && !live) fit([...plan, ...here])
  }, [ready, plan, here, open, Boolean(live)]) // eslint-disable-line react-hooks/exhaustive-deps

  // ---------- the trip being recorded, or the one that is open ----------
  const spot = useRef<Marker | null>(null)
  const last = live?.rec.parts.at(-1)?.p.at(-1)
  useEffect(() => {
    if (!ready || !live) return
    // shortcut: every new position draws the whole line again; only the last hours of a very long day would feel it
    put('trip', live.rec.parts)
    if (!last || !map.current) return
    spot.current ??= new maplibregl.Marker({ element: pin('trip-me', '', tr('You are here')) }).setLngLat([last[0], last[1]]).addTo(map.current)
    spot.current.setLngLat([last[0], last[1]])
    if (!map.current.getBounds().contains([last[0], last[1]]) || map.current.getZoom() < 12) map.current.easeTo({ center: [last[0], last[1]], zoom: Math.max(15, map.current.getZoom()), duration: calm ? 0 : 700 })
  }, [ready, live, last, calm])
  useEffect(() => {
    if (live) return setOpenId(null)
    spot.current?.remove()
    spot.current = null
    if (ready) put('trip', drawn)
  }, [ready, Boolean(live), drawn]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (ready && open) fit(spotsOf(drawn), 45)
    return stopReplay
  }, [ready, drawn]) // eslint-disable-line react-hooks/exhaustive-deps

  // ---------- replay: the camera follows the line, tilted, in 10 to 20 seconds ----------
  const runner = useRef<Marker | null>(null)
  function stopReplay() {
    if (!frame.current) return
    cancelAnimationFrame(frame.current)
    frame.current = 0
    runner.current?.remove()
    put('whole', [])
    put('trip', shown.current)
    setPlaying(false)
  }
  const shown = useRef(drawn)
  useEffect(() => {
    shown.current = drawn
  }, [drawn])
  function replay() {
    const m = map.current
    if (!m || !drawn.length) return
    stopReplay()
    setPlaying(true)
    box.current?.scrollIntoView({ block: 'center', behavior: calm ? 'auto' : 'smooth' }) // on a phone the map may be out of sight
    const far = stats(drawn).metres
    const long = Math.min(20_000, 10_000 + far / 5)
    const zoom = Math.min(16, Math.max(10, 16.2 - Math.log2(Math.max(1, far / 1500))))
    const head = (d: number) => upTo(drawn, d).at(-1)!.p.at(-1)!
    let [x, y] = head(0)
    const turn = (d: number) => {
      const [a, b] = [head(d), head(Math.min(far, d + far * 0.05))]
      return (Math.atan2((b[0] - a[0]) * Math.cos((a[1] * Math.PI) / 180), b[1] - a[1]) * 180) / Math.PI
    }
    let bearing = turn(0)
    runner.current = new maplibregl.Marker({ element: pin('trip-me', '', tr('The trip')) }).setLngLat([x, y]).addTo(m)
    put('whole', drawn)
    put('trip', [])
    if (!calm) m.jumpTo({ center: [x, y], zoom, pitch: 60, bearing })
    let start = 0, before = 0
    const tick = (now: number) => {
      start ||= now
      const f = Math.min(1, (now - start) / long)
      const d = far * f
      const done = upTo(drawn, d)
      const [hx, hy] = done.at(-1)!.p.at(-1)!
      put('trip', done)
      runner.current?.setLngLat([hx, hy])
      if (!calm) {
        const soft = (speed: number) => 1 - Math.exp((-(now - (before || now)) / 1000) * speed) // the same on slow and fast phones
        x += (hx - x) * soft(4)
        y += (hy - y) * soft(4)
        if (f < 0.94) bearing += ((((turn(d) - bearing) % 360) + 540) % 360 - 180) * soft(0.9)
        m.jumpTo({ center: [x, y], zoom, pitch: 60, bearing })
      }
      before = now
      if (f < 1) frame.current = requestAnimationFrame(tick)
      else {
        stopReplay()
        fit(spotsOf(drawn), 45)
      }
    }
    frame.current = requestAnimationFrame(tick)
  }

  // ---------- buttons ----------
  function start(m: Mode) {
    if (!('geolocation' in navigator)) return setError(tr('This phone cannot share its location.'))
    setError('')
    setInfo('')
    setChanging(false)
    setMode(m)
    goTrip(key, m)
  }
  async function stop() {
    setChanging(false)
    try {
      const trip = await stopTrip(me)
      await load()
      if (trip) setOpenId(trip.id)
      else setInfo(tr('Nothing was recorded: the phone did not move, or found no signal.'))
    } catch {
      setError(tr('This phone could not save the trip. Free some space, then press Stop again.'))
    }
  }
  async function share(trip: Trip) {
    const parts = simplify(hideEnds(trip.parts))
    if (!parts.length) return setError(tr('This trip is too short to share: the first and last 200 m stay hidden.'))
    setBusy('share')
    setError('')
    const summary = trip.summary.map((s) => ({ mode: s.mode, metres: Math.round(s.metres), seconds: Math.round(s.seconds) }))
    const { data, error: e } = await supabase.rpc('add_tour_trip', { p_tour: tour.id, p_started: trip.started_at, p_parts: parts, p_summary: summary })
    if (e) {
      setBusy('')
      return setError(errorText(e))
    }
    await deleteLocalTrip(trip.id).catch(() => {})
    await load()
    setBusy('')
    setOpenId(data as string)
    setInfo(tr('Shared. The people in this tour can see it now.'))
    void navigate(`${loc.pathname}${loc.search}`, { replace: true, state: { share: 'trip' } }) // offers a post or a story
  }
  async function remove(trip: Trip) {
    setSure('')
    setError('')
    const { error: e } = trip.local
      ? await deleteLocalTrip(trip.id).then(() => ({ error: null }), (error: Error) => ({ error }))
      : await supabase.from('tour_trips').delete().eq('id', trip.id)
    if (e) return setError(errorText(e))
    setOpenId(null)
    await load()
  }
  async function draw(trip: Trip, height: 1350 | 1920): Promise<Blob> {
    const parts = trip.local && hide ? simplify(hideEnds(trip.parts)) : drawn
    if (!parts.length) throw new Error(tr('This trip is too short to share: the first and last 200 m stay hidden.'))
    const { tripPicture } = await import('../../lib/tripPicture')
    const n = total(trip)
    return tripPicture({
      parts, height, title: tour.title, under: [tour.destination, dayOf(trip)].filter(Boolean).join(' · '),
      numbers: [[km(n.metres), tr('Distance')], [time(n.seconds), tr('Time')], ...(places.length ? [[num(places.length), places.length === 1 ? tr('Place') : tr('Places')] as [string, string]] : [])],
      ways: trip.summary.map((s) => ({ color: modeOf(s.mode).color, text: `${tr(modeOf(s.mode).label)} ${km(s.metres)}` })),
      made: tr('made with Haatmilao'),
    }).catch(() => {
      throw new Error(tr('Could not make the picture. Check your internet and try again.'))
    })
  }
  async function picture(trip: Trip, height: 1350 | 1920) {
    setBusy(String(height))
    setError('')
    try {
      await sharePicture(await draw(trip, height), `trip-${height}.jpg`, tour.title, tour.title)
    } catch (e) {
      setError(errorText(e))
    }
    setBusy('')
  }

  const places = useMemo(() => (open ? visited(drawn, plan) : []), [open, drawn, plan])
  const picker = (now: Mode, pick: (m: Mode) => void) => (
    <div className="grid grid-cols-3 gap-2" role="group" aria-label={tr('How do you travel?')}>
      {MODES.map((m) => (
        <button key={m.id} type="button" aria-pressed={now === m.id} onClick={() => pick(m.id)} className="trip-mode" style={{ '--way': m.color } as CSSProperties}>
          <ModeIcon mode={m.id} size={16} />
          <span className="truncate">{tr(m.label)}</span>
        </button>
      ))}
    </div>
  )

  return (
    <>
      <Card className="overflow-hidden p-0">
        <div className="relative">
          <div ref={box} className="trip-map h-[340px] w-full md:h-[440px]" role="application" aria-label={tr('Map of the tour')} />
          {offline && !ready && <p className="absolute inset-x-4 top-4 text-center text-sm text-ink-700">{tr('The map needs internet. Recording works without it.')}</p>}
        </div>
        <p className="border-t border-ink-900/8 px-4 py-1.5 text-xs text-ink-700">{tr('Map ©')} <a className="underline" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">{tr('OpenStreetMap contributors')}</a> · <a className="underline" href="https://openfreemap.org" target="_blank" rel="noopener noreferrer">{tr('OpenFreeMap')}</a> {tr('· OpenMapTiles')}</p>
        {children}
      </Card>

      {error && <Notice>{error}</Notice>}
      {info && <Notice tone="info">{info}</Notice>}

      {/* recording */}
      <Card className="space-y-3 p-4">
        {!live && (
          <>
            <div>
              <p className="text-[15px] font-semibold text-ink-950">{tr('Record a trip')}</p>
              <p className="mt-0.5 text-sm leading-5 text-ink-700">{tr('Pick how you travel. Only you see the trip, until you share it.')}</p>
            </div>
            {picker(mode, setMode)}
            <Button className="w-full" onClick={() => start(mode)} disabled={elsewhere}>
              <Play size={17} strokeWidth={2} aria-hidden /> {tr('Start')}
            </Button>
            <p className="text-xs leading-4 text-ink-700">
              {elsewhere ? tr('You are recording a trip in another tour. Stop that one first.') : tr('Keep Haatmilao open and the screen on. With the screen off your phone sends no position, and that part shows as a gap.')}
            </p>
          </>
        )}
        {live && (
          <>
            <div className="flex items-center gap-2 text-sm font-medium text-ink-950" role="status">
              <span className={`trip-dot ${live.rec.on ? 'is-on' : ''}`} aria-hidden />
              <span>{live.rec.on ? tr('Recording') : tr('Paused')}</span>
              <span className="ml-auto flex items-center gap-1.5 text-ink-700"><ModeIcon mode={live.rec.mode} size={17} /> {tr(modeOf(live.rec.mode).label)}</span>
            </div>
            <dl className="grid grid-cols-3 gap-2">
              {[[km(live.metres, 2), tr('Distance')], [watchTime(live.seconds), tr('Time')], [live.rec.on && live.speed !== null ? tr('{v} km/h', { v: num(Math.round(live.speed * 3.6)) }) : '–', tr('Speed')]].map(([v, l]) => (
                <div key={l} className="min-w-0">
                  <dd className="truncate text-[19px] font-semibold tabular-nums text-ink-950">{v}</dd>
                  <dt className="text-xs text-ink-700">{l}</dt>
                </div>
              ))}
            </dl>
            {live.problem === 'denied' && <Notice>{tr('Location is off. Allow it for this site, then press Continue.')}</Notice>}
            {live.problem === 'signal' && <Notice tone="caution">{tr('Looking for a signal. Under the open sky it is faster.')}</Notice>}
            {live.problem === 'storage' && <Notice tone="caution">{tr('This phone is full, so the trip is lost if you close Haatmilao.')}</Notice>}
            {changing && picker(live.rec.mode, start)}
            <div className="grid grid-cols-3 gap-2">
              {live.rec.on ? (
                <Button kind="secondary" className="h-11! px-2! text-sm!" onClick={pauseTrip}><Pause size={16} aria-hidden /> {tr('Pause')}</Button>
              ) : (
                <Button className="h-11! px-2! text-sm!" onClick={() => start(live.rec.mode)}><Play size={16} aria-hidden /> {tr('Continue')}</Button>
              )}
              <Button kind="secondary" className="h-11! px-2! text-sm!" aria-expanded={changing} onClick={() => setChanging((c) => !c)}><Repeat2 size={16} aria-hidden /> {tr('Change')}</Button>
              <Button kind="danger" className="h-11! px-2! text-sm!" onClick={() => void stop()}><Square size={15} aria-hidden /> {tr('Stop')}</Button>
            </div>
            <p className="text-xs leading-4 text-ink-700">{tr('Keep Haatmilao open and the screen on. With the screen off your phone sends no position, and that part shows as a gap.')}</p>
          </>
        )}
      </Card>

      {/* finished trips */}
      {trips.length > 0 && !live && (
        <Card className="divide-y divide-ink-100/80 overflow-hidden">
          {trips.map((trip) => {
            const n = total(trip)
            const on = trip.id === openId
            return (
              <div key={trip.id}>
                <button type="button" aria-expanded={on} className="flex min-h-14 w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-ink-100/40" onClick={() => (setOpenId(on ? null : trip.id), setSure(''), setInfo(''), setError(''))}>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-sm font-medium text-ink-950">{trip.user_id === me ? tr('My trip') : tr('Trip of {name}', { name: names[trip.user_id] ?? tr('Someone') })}</span>
                    <span className="truncate text-xs text-ink-700">{dayOf(trip)}{trip.local && ` · ${tr('only on this phone')}`}</span>
                  </span>
                  <span className="shrink-0 text-right text-sm tabular-nums text-ink-950">{km(n.metres)}<span className="block text-xs text-ink-700">{time(n.seconds)}</span></span>
                </button>
                {on && (
                  <div className="space-y-3 px-4 pb-4">
                    <ul className="space-y-1.5">
                      {trip.summary.map((s) => (
                        <li key={s.mode} className="flex items-center gap-2 text-sm text-ink-900">
                          <span className="trip-way" style={{ background: modeOf(s.mode).color }} aria-hidden />
                          <ModeIcon mode={s.mode} size={16} /> {tr(modeOf(s.mode).label)}
                          <span className="ml-auto tabular-nums text-ink-700">{km(s.metres)} · {time(s.seconds)}</span>
                        </li>
                      ))}
                    </ul>
                    {places.length > 0 && <p className="text-sm text-ink-700">{tr('Places on the way: {list}', { list: places.map((x) => x.name).join(', ') })}</p>}
                    <Button kind="secondary" className="h-11! w-full text-sm!" disabled={!ready} onClick={playing ? stopReplay : replay}>
                      {playing ? <Square size={15} aria-hidden /> : <CirclePlay size={17} aria-hidden />} {playing ? tr('Stop the replay') : tr('Replay in 3D')}
                    </Button>
                    <div className="grid grid-cols-2 gap-2">
                      <Button kind="secondary" className="h-11! px-2! text-sm!" busy={busy === '1350'} disabled={Boolean(busy)} onClick={() => void picture(trip, 1350)}><Image size={16} aria-hidden /> {tr('Post picture')}</Button>
                      <Button kind="secondary" className="h-11! px-2! text-sm!" busy={busy === '1920'} disabled={Boolean(busy)} onClick={() => void picture(trip, 1920)}><Image size={16} aria-hidden /> {tr('Story picture')}</Button>
                    </div>
                    <ShareAfter
                      auto="trip"
                      className="btn-glass h-11 w-full gap-2 text-sm"
                      item={{ title: tour.title, words: `${tour.title}, ${km(n.metres)}`, picture: async (kind) => new File([await draw(trip, kind === 'post' ? 1350 : 1920)], 'trip.jpg', { type: 'image/jpeg' }) }}
                    >
                      <SquarePen size={16} aria-hidden /> {tr('Put it in a post or story')}
                    </ShareAfter>
                    {trip.local && (
                      <>
                        <label className="flex min-h-11 items-center gap-3 text-sm leading-5 text-ink-900">
                          <input type="checkbox" checked={hide} onChange={(e) => setHide(e.target.checked)} className="size-5 shrink-0 accent-[var(--color-accent-strong)]" />
                          {tr('Hide the first and last 200 m in the picture, so nobody sees where you live')}
                        </label>
                        <Button className="w-full" busy={busy === 'share'} disabled={Boolean(busy)} onClick={() => void share(trip)}><Send size={16} aria-hidden /> {tr('Share with the group')}</Button>
                        <p className="text-xs leading-4 text-ink-700">{tr('The group never gets the first and last 200 m.')}</p>
                      </>
                    )}
                    {trip.user_id === me && (sure === trip.id ? (
                      <div className="grid grid-cols-2 gap-2">
                        <Button kind="danger" className="h-11! text-sm!" onClick={() => void remove(trip)}>{tr('Yes, delete')}</Button>
                        <Button kind="secondary" className="h-11! text-sm!" onClick={() => setSure('')}>{tr('Keep it')}</Button>
                      </div>
                    ) : (
                      <button type="button" className="flex min-h-11 items-center gap-2 text-sm font-medium text-urgent" onClick={() => setSure(trip.id)}><Trash2 size={15} aria-hidden /> {tr('Delete this trip')}</button>
                    ))}
                  </div>
                )}
              </div>
            )
          })}
        </Card>
      )}
    </>
  )
}
