// Stay (/stay): find a hotel, guest house or cabin on a map. Opened from a tour chat's "+" tray (it knows the
// tour's place and dates) or on its own. Steps: ask where -> a loading screen while hotels are found ->
// the map (flat, 3D when you zoom in) with pins and a list of picks -> tap a pin for details and booking links.
// Real hotels come from OpenStreetMap; prices and deals live on the booking sites, so we only link to them.
import { ErrorBoundary } from '../components/ErrorBoundary'
import { DateBoxes } from '../components/DateBoxes'
import { flushSync } from 'react-dom'
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { ArrowLeft, Check, ChevronLeft, ChevronRight, ExternalLink, LocateFixed, MapPin, Phone, Search, Share2, Star, X, Clock, Mail, BedDouble } from 'lucide-react'
import { LogoAssemble } from '../components/LogoAssemble'
import { openAssistant } from '../components/Assistant'
import { AiGlyph } from '../components/NowGlyphs'
import { KIND_STYLE, KINDS_IN_ORDER, KindBadge } from '../components/stay/pins'
import { Button } from '../components/ui'
import { areaName, currentPosition, searchPlace } from '../lib/geo'
import { useGoUp } from '../lib/trail'
import { usePlaces } from '../lib/places'
import { bookingLinks, reviewLinks, fetchHotels, rankHotels, tierOf, type Bounds, type Hotel, type Stay as StayDates } from '../lib/hotels'
import type { Prices } from '../lib/hotelPrices'
import { moneyLocale, num, t as tr } from '../lib/i18n'

const StayMap = lazy(() => import('../components/stay/StayMap').then((m) => ({ default: m.StayMap })))

type LatLng = { lat: number; lng: number }
const today = () => new Date().toISOString().slice(0, 10)
const plusDays = (iso: string, n: number) => new Date(Date.parse(iso) + n * 86_400_000).toISOString().slice(0, 10)
const around = (c: LatLng, d = 0.045): Bounds => ({ south: c.lat - d, west: c.lng - d, north: c.lat + d, east: c.lng + d })

function useDark() {
  const [dark, setDark] = useState(() => document.documentElement.dataset.theme === 'dark')
  useEffect(() => {
    const o = new MutationObserver(() => setDark(document.documentElement.dataset.theme === 'dark'))
    o.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
    return () => o.disconnect()
  }, [])
  return dark
}

const LOADING_LINES = ['Looking for hotels around', 'Checking guest houses and cabins', 'Placing pins on the map', 'Nearly there']

export default function Stay() {
  const [params] = useSearchParams()
  const up = useGoUp()
  const dark = useDark()
  const lat = Number(params.get('lat'))
  const lng = Number(params.get('lng'))
  const fromTour = params.get('lat') && Number.isFinite(lat) && Number.isFinite(lng) ? { name: params.get('name') ?? 'the tour', lat, lng } : null
  const [step, setStep] = useState<'ask' | 'loading' | 'map'>('ask')
  const [place, setPlace] = useState<{ name: string; lat: number; lng: number } | null>(null)
  const [hotels, setHotels] = useState<Hotel[]>([])
  const [selected, setSelected] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [threeD, setThreeD] = useState(false)
  const [note, setNote] = useState('')
  const [dropping, setDropping] = useState(false)
  const [pending, setPending] = useState('') // the place being searched, named on the loading screen
  const [refreshing, setRefreshing] = useState(false) // "Search this area" is running
  const [searching, setSearching] = useState(false) // the search box in the map's top bar is open
  const [kind, setKind] = useState('Hotel') // which type of place to show: 'Hotel' first, or 'all'
  const [tab, setTab] = useState<'all' | 'saver' | 'comfort'>('all') // which price side is in focus
  const [view, setView] = useState<{ b: Bounds; c: LatLng } | null>(null)
  const [dates, setDates] = useState<StayDates>(() => {
    const from = params.get('from')
    const to = params.get('to')
    const a = from && /^\d{4}-\d{2}-\d{2}$/.test(from) && from >= today() ? from : plusDays(today(), 7)
    const b = to && /^\d{4}-\d{2}-\d{2}$/.test(to) && to > a ? to : plusDays(a, 2)
    return { checkin: a, checkout: b, guests: Math.min(10, Math.max(1, Number(params.get('n')) || 2)) }
  })

  // quiet = "Search this area": the map stays where it is (no loading screen, no jump back to the first zoom)
  const search = useCallback(async (p: { name: string; lat: number; lng: number }, bounds?: Bounds, quiet = false) => {
    if (quiet) setRefreshing(true)
    else (setPending(p.name), setStep('loading'))
    setError('')
    setSelected(null)
    const t0 = Date.now()
    try {
      const list = await fetchHotels(bounds ?? around(p))
      if (!quiet) await new Promise((r) => setTimeout(r, Math.max(0, 1100 - (Date.now() - t0)))) // let the loading screen be seen
      setPlace(p)
      setHotels(list)
    } catch (e) {
      setHotels([])
      setPlace(p)
      setError(tr((e as Error).message))
    }
    setRefreshing(false)
    setStep('map')
  }, [])

  const ofKind = useMemo(() => (kind === 'all' ? hotels : hotels.filter((h) => h.kind === kind)), [hotels, kind])
  const ranked = useMemo(() => (place ? rankHotels(ofKind, place, tab === 'comfort' ? 'comfort' : 'saver') : []), [ofKind, place, tab])
  const shown = useMemo(() => (tab === 'all' ? ranked : ranked.filter((h) => tierOf(h) === tab)), [ranked, tab])
  const chosen = hotels.find((h) => h.id === selected) ?? null

  // the 3D notice appears for a few seconds, and is read out (aria-live)
  const on3D = useCallback((on: boolean) => {
    setThreeD(on)
    setNote(on ? tr('3D view on. Tap a pin to fly to a hotel.') : '')
    if (on) setTimeout(() => setNote(''), 4500)
  }, [])

  // phone: the whole screen. Wide window: a rounded panel beside the side bar, which stays visible
  return (
    <div className="fixed inset-0 z-[1100] flex h-svh flex-col overflow-hidden bg-paper md:bottom-3 md:left-[236px] md:right-3 md:top-3 md:h-auto md:rounded-[20px] lg:left-[256px]">
      {step === 'ask' && <Ask fromTour={fromTour} onGo={search} onPin={() => { setPlace({ name: 'your pin', lat: 23.8103, lng: 90.4125 }); setHotels([]); setDropping(true); setStep('map') }} onBack={up} />}
      {step === 'loading' && <Loading name={pending || place?.name || ''} />}
      {step === 'map' && place && (
        <div className="relative min-h-0 flex-1">
          <Suspense fallback={<div className="absolute inset-0" aria-busy />}>
            <ErrorBoundary part="map"><StayMap
              centre={place}
              hotels={ranked}
              focus={tab}
              selectedId={selected}
              dark={dark}
              onSelect={setSelected}
              onThreeD={on3D}
              onMoved={(b, c) => setView({ b, c })}
              dropping={dropping}
              onDrop={(p) => { setDropping(false); void search({ name: 'your pin', ...p }) }}
            /></ErrorBoundary>
          </Suspense>

          <div className="absolute inset-x-0 top-0 flex items-center gap-2 p-3" style={{ paddingTop: 'max(12px, env(safe-area-inset-top))' }}>
            <button type="button" aria-label={tr('Back')} onClick={() => setStep('ask')} className="glass-strong grid size-11 place-items-center rounded-[14px] text-ink-900">
              <ArrowLeft size={20} />
            </button>
            {searching ? (
              <MapSearch onGo={(p) => { setSearching(false); void search(p) }} onClose={() => setSearching(false)} />
            ) : (
              <>
                <div className="glass-strong min-w-0 flex-1 rounded-[14px] px-3 py-2">
                  <p className="truncate text-sm font-semibold text-ink-950">{tr(place.name)}</p>
                  <p className="text-xs text-ink-700">{dropping ? tr('Tap the map to drop your pin') : `${tr(kind === 'all' || !KIND_STYLE[kind] ? 'Places' : KIND_STYLE[kind].plural)}: ${num(ranked.length)} · ${threeD ? tr('3D view') : tr('flat view, zoom in for 3D')}`}</p>
                </div>
                <button type="button" aria-label={tr('Search for another place')} onClick={() => setSearching(true)} className="glass-strong grid size-11 shrink-0 place-items-center rounded-[14px] text-ink-900">
                  <Search size={20} />
                </button>
              </>
            )}
          </div>

          {/* the notice, "Search this area" and any error stack in one column, so they never sit on top of each other */}
          <div className="pointer-events-none absolute inset-x-0 top-[76px] flex flex-col items-center gap-2 pl-3 pr-14 lg:pl-[424px]">
            <p role="status" aria-live="polite" className={`glass-strong pointer-events-auto rounded-[12px] px-3 py-2 text-sm font-medium text-ink-950 ${note ? 'reveal-mask' : 'hidden'}`}>
              {tr(note)}
            </p>
            {view && !dropping && (
              <button
                type="button"
                disabled={refreshing}
                onClick={async () => {
                  // the header names the area now in view (a town, not a street, not the first place searched)
                  setRefreshing(true)
                  const name = (await areaName(view.c)) || 'This map area'
                  void search({ name, lat: view.c.lat, lng: view.c.lng }, view.b.north - view.b.south < 0.25 ? view.b : around(view.c), true)
                }}
                className="btn-glass pointer-events-auto h-11 px-4 text-sm"
              >
                <Search size={16} /> {refreshing ? tr('Searching…') : tr('Search this area')}
              </button>
            )}
            {error && (
              <div role="alert" className="glass-strong pointer-events-auto w-full rounded-[14px] p-3 text-sm text-urgent">
                {error}
                <Button kind="secondary" className="mt-2 h-11! w-full text-sm!" onClick={() => void search(place)}>{tr('Try again')}</Button>
              </div>
            )}
          </div>

          {chosen ? (
            <Details h={chosen} place={place.name} tourId={params.get('tour')} dates={dates} setDates={setDates} onClose={() => setSelected(null)} />
          ) : (
            !dropping && <Picks place={place.name} list={shown} all={ranked.length} unrated={ranked.filter((h) => tierOf(h) === 'unknown').length} found={hotels.length} kind={kind} setKind={setKind} tab={tab} setTab={setTab} onPick={setSelected} />
          )}
        </div>
      )}
    </div>
  )
}

// ---------- step 1: where? ----------
function Ask({ fromTour, onGo, onPin, onBack }: { fromTour: { name: string; lat: number; lng: number } | null; onGo: (p: { name: string; lat: number; lng: number }) => void; onPin: () => void; onBack: () => void }) {
  const [text, setText] = useState('')
  const [options, setOptions] = useState<{ label: string; point: LatLng }[]>([])
  const [active, setActive] = useState(-1)
  const [msg, setMsg] = useState('')
  
  // suggestions while typing come from our own list of Bangladesh places (no outside call per key press: the free
  // OpenStreetMap search forbids that). A full search runs only when you press Enter or tap "Search the map for ...".
  const places = usePlaces()
  function type(v: string) {
    setText(v)
    setActive(-1)
    setMsg('')
    const q = v.trim().toLowerCase()
    setOptions(
      q.length < 2
        ? []
        : places
            .filter((p) => p.name.toLowerCase().includes(q))
            .slice(0, 6)
            .map((p) => ({ label: p.name, point: { lat: p.lat, lng: p.lng } })),
    )
  }
  async function searchMap() {
    setMsg('')
    try {
      const found = await searchPlace(text)
      if (found.length === 0) setMsg(tr('Nothing found. Try another spelling, or drop a pin on the map.'))
      else if (found.length === 1) go(found[0])
      else setOptions(found)
    } catch {
      setMsg(tr('Place search is not answering. Try again, or drop a pin.'))
    }
  }
  const go = (o: { label: string; point: LatLng }) => onGo({ name: o.label, ...o.point })

  return (
    <div className="mx-auto flex w-full max-w-[520px] flex-1 flex-col px-4 pb-6" style={{ paddingTop: 'max(12px, env(safe-area-inset-top))' }}>
      <button type="button" aria-label={tr('Back')} onClick={onBack} className="grid size-11 place-items-center rounded-[12px] text-ink-700 hover:bg-ink-100">
        <ArrowLeft size={20} />
      </button>
      <h1 className="mt-6 text-[28px] font-semibold leading-9 tracking-tight text-ink-950">{tr('Where do you want to book a hotel?')}</h1>
      <p className="mt-2 text-base leading-6 text-ink-700">{tr('Type a town, a beach or a hotel name. You can also use your location or drop a pin.')}</p>

      <div className="relative mt-5">
        <label htmlFor="stay-q" className="sr-only">{tr('Place')}</label>
        <Search size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-500" aria-hidden />
        <input
          id="stay-q"
          role="combobox"
          aria-expanded={options.length > 0}
          aria-controls="stay-options"
          aria-activedescendant={active >= 0 ? `stay-o${active}` : undefined}
          autoComplete="off"
          value={text}
          onChange={(e) => type(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') (e.preventDefault(), setActive((a) => Math.min(options.length - 1, a + 1)))
            else if (e.key === 'ArrowUp') (e.preventDefault(), setActive((a) => Math.max(0, a - 1)))
            else if (e.key === 'Enter') (e.preventDefault(), active >= 0 && options[active] ? go(options[active]) : text.trim().length >= 3 ? void searchMap() : options[0] && go(options[0]))
            else if (e.key === 'Escape') setOptions([])
          }}
          placeholder={tr('Cox\'s Bazar, Sylhet, Sajek…')}
          className="h-14 w-full rounded-[14px] border border-ink-300 bg-surface pl-10 pr-3 text-[16px] text-ink-950 placeholder:text-ink-500"
        />
        {options.length > 0 && (
          <ul id="stay-options" role="listbox" className="pop glass-strong absolute inset-x-0 top-full z-10 mt-1 overflow-hidden rounded-[14px]">
            {options.map((o, i) => (
              <li key={o.label + i} id={`stay-o${i}`} role="option" aria-selected={i === active}>
                <button type="button" onClick={() => go(o)} className={`flex min-h-12 w-full items-center gap-2 px-3 text-left text-[15px] text-ink-900 ${i === active ? 'bg-accent-tint' : ''}`}>
                  <MapPin size={16} className="shrink-0 text-accent-strong" aria-hidden /> <span className="truncate">{tr(o.label)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {text.trim().length >= 3 && (
        <Button kind="secondary" className="mt-2 w-full" onClick={() => void searchMap()}>
          <Search size={18} /> {tr('Search the map for “')}{text.trim().slice(0, 30)}”
        </Button>
      )}
      <div className="mt-4 grid gap-2">
        {fromTour && (
          <Button onClick={() => onGo(fromTour)}>
            <MapPin size={18} /> {tr('Near the tour:')} {fromTour.name}
          </Button>
        )}
        <Button kind="secondary" onClick={() => currentPosition().then((p) => onGo({ name: 'Near you', ...p })).catch((e: Error) => setMsg(tr(e.message)))}>
          <LocateFixed size={18} /> {tr('Use my location')}
        </Button>
        <Button kind="secondary" onClick={onPin}>
          <MapPin size={18} /> {tr('Drop a pin on the map')}
        </Button>
      </div>
      {msg && <p role="alert" className="mt-3 text-sm text-urgent">{msg}</p>}
      <p className="mt-auto pt-6 text-xs leading-5 text-ink-500">{tr('Hotels and map data from OpenStreetMap contributors. Tap a place to see live prices where we can find them.')}</p>
    </div>
  )
}

// ---------- step 2: loading ----------
function Loading({ name }: { name: string }) {
  const [i, setI] = useState(0)
  useEffect(() => {
    const t = setInterval(() => setI((n) => Math.min(n + 1, LOADING_LINES.length - 1)), 900)
    return () => clearInterval(t)
  }, [])
  return (
    <div role="status" aria-live="polite" className="flex flex-1 flex-col items-center justify-center gap-6 px-6 text-center">
      <LogoAssemble size={84} bare />
      <p key={i} className="stay-loading-line text-[18px] font-semibold text-ink-950">
        {LOADING_LINES[i]}
        {i === 0 && name ? ` ${name.split(',')[0]}` : ''}…
      </p>
      <div className="w-full max-w-[320px] space-y-3" aria-hidden>
        {[0, 1, 2].map((n) => (
          <div key={n} className="stay-skeleton h-14 rounded-[14px]" style={{ opacity: 1 - n * 0.25 }} />
        ))}
      </div>
    </div>
  )
}

// The tapped card grows into the details sheet (one element changing size, not a new one popping up).
// Uses the browser's view transition where it exists; elsewhere the sheet just opens.
function expandTo(card: HTMLElement, change: () => void) {
  const doc = document as Document & { startViewTransition?: (cb: () => void) => unknown }
  if (!doc.startViewTransition || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return change()
  card.style.viewTransitionName = 'stay-card'
  doc.startViewTransition(() => flushSync(change))
}

// Google Maps search for the place (free link, no key): Google shows its own photos, star score and reviews there.
const mapsLink = (h: Hotel, place: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${h.name} ${place === 'Near you' || place === 'your pin' ? '' : place.split(',')[0]}`.trim())}`

// ---------- the picks ----------
function Picks({ place, list, all, unrated, found, kind, setKind, tab, setTab, onPick }: { place: string; list: Hotel[]; all: number; unrated: number; found: number; kind: string; setKind: (k: string) => void; tab: 'all' | 'saver' | 'comfort'; setTab: (t: 'all' | 'saver' | 'comfort') => void; onPick: (id: string) => void }) {
  // the question typed into Haatmilao AI: the top places (names only, from OpenStreetMap) and what matters; under the 400 character limit
  const names = list.slice(0, 5).map((h) => h.name).join(', ')
  const askAbout = `I am booking a stay${names ? ` and found: ${names}` : ''}. I care most about ${tab === 'saver' ? 'saving money' : tab === 'comfort' ? 'comfort' : 'a good balance of price and comfort'}. Which should I look at first, and what should I check before booking?`.slice(0, 400)
  const TABS = [
    { id: 'all', label: 'All' },
    { id: 'saver', label: 'Save money' },
    { id: 'comfort', label: 'More comfort' },
  ] as const
  // A mouse wheel only scrolls up and down, so on a PC the row of cards could not move sideways. The wheel now
  // moves the row (while it can still move that way), and two arrow buttons (shown with a mouse) do the same.
  const row = useRef<HTMLUListElement>(null)
  const empty = list.length === 0
  useEffect(() => {
    const el = row.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return // already a sideways wheel or trackpad swipe
      const max = el.scrollWidth - el.clientWidth
      if ((e.deltaY < 0 && el.scrollLeft <= 0) || (e.deltaY > 0 && el.scrollLeft >= max - 1)) return // at the end: let the page scroll
      e.preventDefault()
      el.scrollLeft += e.deltaY
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [empty])
  const slide = (dir: 1 | -1) => row.current?.scrollBy({ left: dir * 480, behavior: 'smooth' })
  return (
    <section aria-label={tr('Hotels')} className="glass-strong absolute inset-x-0 bottom-0 max-h-[52svh] overflow-y-auto rounded-t-[20px] p-3 lg:inset-x-auto lg:bottom-3 lg:left-3 lg:top-[76px] lg:max-h-none lg:w-[400px] lg:rounded-[20px]" style={{ paddingBottom: 'max(12px, env(safe-area-inset-bottom))' }}>
      <div className="flex items-center gap-2">
        <label className="min-w-0 flex-1">
          <span className="sr-only">{tr('Type of place')}</span>
          <select value={kind} onChange={(e) => setKind(e.target.value)} className="h-11 w-full min-w-0 rounded-[10px] border border-ink-300 bg-surface px-2 text-[15px] font-medium text-ink-950">
            {KINDS_IN_ORDER.map((k) => <option key={k} value={k}>{tr(KIND_STYLE[k].plural)}</option>)}
            <option value="all">{tr('All types')}</option>
          </select>
        </label>
        {/* the same animated Haatmilao AI button as on Home; it opens the assistant with a question about these places typed in */}
        <button type="button" aria-label={tr('Ask Haatmilao AI for help choosing')} onClick={() => openAssistant(askAbout)} className="ai-launch h-11 shrink-0 px-4 text-[15px]">
          <AiGlyph size={17} /> {tr('AI')}
        </button>
      </div>
      {/* three equal buttons on their own line, so they can never sit on top of the type menu */}
      <div role="group" aria-label={tr('Price side')} className="mt-2 grid grid-cols-3 gap-1.5 text-xs">
        {TABS.map((t) => (
          <button key={t.id} type="button" aria-pressed={tab === t.id} onClick={() => setTab(t.id)} className={`h-11 min-w-0 rounded-[10px] px-1 text-center font-medium leading-tight ${tab === t.id ? 'bg-accent text-on-accent' : 'bg-ink-100 text-ink-900'}`}>
            {tr(t.label)}
          </button>
        ))}
      </div>
      <div className="mt-1.5 flex items-center justify-between gap-2">
        <p className="text-xs text-ink-700">
          {list.length} {tr('shown')}{tab === 'all' ? '' : tr(' of {all}', { all })}
          {tab !== 'all' && unrated > 0 ? tr(' · {unrated} with no rating listed only show under All', { unrated }) : ''}
        </p>
        {/* shown with a mouse only; on a phone you swipe */}
        <span className={`${empty ? "hidden!" : "hidden"} gap-1.5 pointer-fine:flex lg:hidden!`}>
          <button type="button" aria-label={tr('Previous hotels')} onClick={() => slide(-1)} className="btn-glass h-11 w-9 shrink-0 px-0!"><ChevronLeft size={18} aria-hidden /></button>
          <button type="button" aria-label={tr('Next hotels')} onClick={() => slide(1)} className="btn-glass h-11 w-9 shrink-0 px-0!"><ChevronRight size={18} aria-hidden /></button>
        </span>
      </div>
      {list.length === 0 ? (
        <p className="py-3 text-sm text-ink-700">{found > 0 && all === 0 ? tr('None of this type in view. Choose “All types” to see every place.') : all > 0 ? tr('None on this price side. Tap All.') : tr('No hotels found in this area yet. Zoom out, move the map, then tap “Search this area”.')}</p>
      ) : (
        <ul ref={row} className="mt-2 flex snap-x gap-2 overflow-x-auto pb-1 lg:snap-none lg:flex-col lg:overflow-x-visible" style={{ scrollbarWidth: 'none' }}>
          {list.slice(0, 100).map((h) => (
            <li key={h.id} className="hairline flex w-[236px] shrink-0 snap-start flex-col rounded-[14px] bg-surface lg:w-full">
              <button type="button" onClick={(e) => expandTo(e.currentTarget.closest('li')!, () => onPick(h.id))} className="min-w-0 flex-1 p-3 pb-1 text-left">
                <span className="flex items-center gap-2"><KindBadge kind={h.kind} size={24} /><span className="truncate text-[15px] font-semibold text-ink-950">{h.name}</span></span>
                <span className="mt-1 flex items-center gap-1 text-xs text-ink-700">
                  {h.kind}
                  {h.stars ? <><Star size={12} className="fill-current text-accent-strong" aria-hidden /> {h.stars} {tr('stars')}</> : tr(' · no rating listed')}
                </span>
              </button>
              {/* quick actions without opening the card: call, and Google Maps (where Google shows its own photos, stars and reviews) */}
              <div className="flex gap-1.5 p-2 pt-1">
                {h.phone && (
                  <a href={`tel:${h.phone.replace(/[^+\d]/g, '')}`} aria-label={tr('Call {name}', { name: h.name })} className="btn-glass h-11 flex-1 px-2 text-xs">
                    <Phone size={14} aria-hidden /> {tr('Call')}
                  </a>
                )}
                <a href={mapsLink(h, place)} target="_blank" rel="noopener noreferrer" aria-label={tr('{name} on Google Maps, with reviews (opens another site)', { name: h.name })} className="btn-glass h-11 flex-1 px-2 text-xs">
                  <Star size={14} aria-hidden /> {tr('Google reviews')}
                </a>
              </div>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-2 px-1 text-xs text-ink-700">{tr('Map ©')} <a className="underline" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">{tr('OpenStreetMap contributors')}</a> · <a className="underline" href="https://openfreemap.org" target="_blank" rel="noopener noreferrer">{tr('OpenFreeMap')}</a> {tr('· OpenMapTiles')}</p>
    </section>
  )
}

// ---------- search for another place from the map ----------
function MapSearch({ onGo, onClose }: { onGo: (p: { name: string; lat: number; lng: number }) => void; onClose: () => void }) {
  const [text, setText] = useState('')
  const [options, setOptions] = useState<{ label: string; point: LatLng }[]>([])
  const [msg, setMsg] = useState('')
  const places = usePlaces() // our own list of places answers while typing; the outside search runs on Enter only
  const go = (o: { label: string; point: LatLng }) => onGo({ name: o.label, ...o.point })
  function type(v: string) {
    setText(v)
    setMsg('')
    const q = v.trim().toLowerCase()
    setOptions(q.length < 2 ? [] : places.filter((p) => p.name.toLowerCase().includes(q)).slice(0, 5).map((p) => ({ label: p.name, point: { lat: p.lat, lng: p.lng } })))
  }
  async function run() {
    if (text.trim().length < 3) return options[0] ? go(options[0]) : setMsg(tr('Type at least 3 letters.'))
    try {
      const found = await searchPlace(text)
      if (found.length === 0) setMsg(tr('Nothing found. Try another spelling.'))
      else if (found.length === 1) go(found[0])
      else setOptions(found)
    } catch {
      setMsg(tr('Place search is not answering. Try again.'))
    }
  }
  return (
    <div className="relative min-w-0 flex-1">
      <div className="glass-strong flex h-11 items-center gap-1 rounded-[14px] pl-3 pr-1">
        <Search size={18} className="shrink-0 text-ink-700" aria-hidden />
        <input
          autoFocus
          aria-label={tr('Search for a place')}
          autoComplete="off"
          value={text}
          onChange={(e) => type(e.target.value)}
          onKeyDown={(e) => (e.key === 'Enter' ? (e.preventDefault(), void run()) : e.key === 'Escape' && onClose())}
          placeholder={tr('Search a town or place')}
          className="stay-bare h-full min-w-0 flex-1 bg-transparent px-1 text-[16px] text-ink-950 placeholder:text-ink-700"
        />
        <button type="button" aria-label={tr('Close search')} onClick={onClose} className="grid size-11 shrink-0 place-items-center rounded-[10px] text-ink-700">
          <X size={18} />
        </button>
      </div>
      {(options.length > 0 || msg) && (
        <ul className="pop glass-strong absolute inset-x-0 top-full z-10 mt-1 overflow-hidden rounded-[14px]">
          {options.map((o, i) => (
            <li key={o.label + i}>
              <button type="button" onClick={() => go(o)} className="flex min-h-11 w-full items-center gap-2 px-3 text-left text-[15px] text-ink-900">
                <MapPin size={16} className="shrink-0 text-accent-strong" aria-hidden /> <span className="truncate">{tr(o.label)}</span>
              </button>
            </li>
          ))}
          {msg && <li role="alert" className="px-3 py-2 text-sm text-urgent">{msg}</li>}
        </ul>
      )}
    </div>
  )
}

// Live nightly prices for this hotel and these dates (api/prices.ts). No answer or no sure match: say so, show nothing.
function LivePrices({ h, dates }: { h: Hotel; dates: StayDates }) {
  const query = new URLSearchParams({ name: h.name, lat: String(h.lat), lng: String(h.lng), checkin: dates.checkin, checkout: dates.checkout, guests: String(dates.guests) }).toString()
  const [got, setGot] = useState<{ query: string; data: Prices | null } | null>(null)
  useEffect(() => {
    const stop = new AbortController()
    const t = setTimeout(() => {
      fetch(`/api/prices?${query}`, { signal: stop.signal })
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error())))
        .then((data: Prices) => setGot({ query, data: Array.isArray(data.offers) ? data : null }))
        .catch(() => stop.signal.aborted || setGot({ query, data: null }))
    }, 400) // the date boxes change one digit at a time
    return () => (clearTimeout(t), stop.abort())
  }, [query])

  const data = got?.query === query ? got.data : undefined
  return (
    <div className="mt-4" aria-live="polite">
      <h3 className="text-sm font-semibold text-ink-950">{tr('Price per night')}</h3>
      {data === undefined ? (
        <p className="mt-1 text-sm text-ink-700">{tr('Checking prices…')}</p>
      ) : !data?.offers.length ? (
        <p className="mt-1 text-sm text-ink-700">{data ? tr('No live price found for this place.') : tr('Live prices are not available right now.')} {tr('The booking sites below may have it.')}</p>
      ) : (
        <>
          <ul className="mt-1.5 divide-y divide-ink-100">
            {data.offers.slice(0, 5).map((o) => (
              <li key={o.site} className="flex items-baseline justify-between gap-3 py-1.5 text-sm text-ink-900">
                <span className="min-w-0 truncate">{o.site}</span>
                <span className="shrink-0 font-mono tabular-nums">
                  ${Math.round(o.usd)}
                  {data.bdt ? <span className="text-ink-700"> {tr('· about ৳')}{Math.round(o.usd * data.bdt).toLocaleString(moneyLocale())}</span> : null}
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-1 text-xs leading-5 text-ink-700">
            {tr('For “')}{data.matched}{tr('”, your dates, one room. Taxes and fees may be extra, so check the final price before you pay. Prices from TripAdvisor data through Xotelo.')}
            {data.bdt ? <> {tr('Taka is a conversion (')}<a className="underline" href="https://www.exchangerate-api.com" target="_blank" rel="noopener noreferrer">{tr('Rates by Exchange Rate API')}</a>).</> : null}
          </p>
        </>
      )}
    </div>
  )
}

// ---------- one hotel ----------
function Details({ h, place, tourId, dates, setDates, onClose }: { h: Hotel; place: string; tourId: string | null; dates: StayDates; setDates: (d: StayDates) => void; onClose: () => void }) {
  const navigate = useNavigate()
  const [copied, setCopied] = useState(false)
  const [shareErr, setShareErr] = useState('')
  const links = bookingLinks(h, place === 'Near you' || place === 'your pin' ? '' : place.split(',')[0], dates)
  const field = 'stay-field mt-1 block h-11 w-full min-w-0 max-w-full rounded-[10px] border border-ink-300 bg-surface px-2 text-[15px] text-ink-950'
  return (
    <section role="dialog" aria-label={h.name} className="glass-strong shadow-tint absolute inset-x-0 bottom-0 max-h-[62svh] overflow-y-auto rounded-t-[20px] p-4 lg:inset-x-auto lg:bottom-3 lg:left-3 lg:top-[76px] lg:max-h-none lg:w-[400px] lg:rounded-[20px]" style={{ viewTransitionName: 'stay-card', paddingBottom: 'max(16px, env(safe-area-inset-bottom))' }}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-2.5">
          <KindBadge kind={h.kind} size={36} />
          <div className="min-w-0">
            <h2 className="text-[20px] font-semibold leading-6 text-ink-950">{h.name}</h2>
            <p className="mt-0.5 text-sm text-ink-700">{h.kind}{h.rooms ? tr(' · {rooms} rooms', { rooms: h.rooms }) : ''}</p>
          </div>
        </div>
        <button type="button" aria-label={tr('Close details')} onClick={onClose} className="grid size-11 shrink-0 place-items-center rounded-[12px] text-ink-700 hover:bg-ink-100">
          <X size={20} />
        </button>
      </div>

      {/* the ways to reach the hotel, first: call, email, website, and its page on Google Maps */}
      <div className="mt-3 grid grid-cols-2 gap-2">
        {h.phone && (
          <a href={`tel:${h.phone.replace(/[^+\d]/g, '')}`} className="btn-primary col-span-2 h-12 px-4 text-[16px]">
            <Phone size={18} aria-hidden /> {tr('Call')} {h.phone}
          </a>
        )}
        {h.email && (
          <a href={`mailto:${h.email}`} className="btn-glass h-11 min-w-0 px-3 text-sm">
            <Mail size={16} aria-hidden /> <span className="truncate">{tr('Email')}</span>
          </a>
        )}
        {h.website && (
          <a href={h.website} target="_blank" rel="noopener noreferrer" className="btn-glass h-11 min-w-0 px-3 text-sm">
            <ExternalLink size={16} aria-hidden /> <span className="truncate">{tr('Website')}</span><span className="sr-only">{tr('(opens another site)')}</span>
          </a>
        )}
        <a href={mapsLink(h, place)} target="_blank" rel="noopener noreferrer" className="btn-glass col-span-2 h-11 px-3 text-sm">
          <MapPin size={16} aria-hidden /> {tr('Open on Google Maps')} <span className="sr-only">{tr('(opens another site)')}</span>
        </a>
      </div>
      {!h.phone && !h.email && !h.website && <p className="mt-2 text-xs text-ink-700">{tr('No phone, email or website is listed for this place in OpenStreetMap. Google Maps may have them.')}</p>}

      {/* what OpenStreetMap knows. Nothing is invented: a missing line means it is not listed there */}
      <div className="mt-3 flex items-center gap-1.5 text-sm text-ink-900" aria-label={h.stars ? tr('{stars} out of 5 stars', { stars: h.stars }) : tr('No star rating listed')}>
        {h.stars ? (
          <>
            <span className="flex" aria-hidden>{[1, 2, 3, 4, 5].map((n) => <Star key={n} size={16} className={n <= h.stars! ? 'fill-current text-accent-strong' : 'text-ink-300'} />)}</span>
            <span className="font-medium">{h.stars} {tr('star hotel rating')}</span>
          </>
        ) : (
          <span className="text-ink-700">{tr('No star rating listed')}</span>
        )}
      </div>
      <p className="mt-1 text-xs text-ink-700">{tr('Guest reviews are not in OpenStreetMap, so we show none. Read them here:')}</p>
      <div className="mt-1.5 flex flex-wrap gap-2">
        {reviewLinks(h, place === 'Near you' || place === 'your pin' ? '' : place.split(',')[0]).map((l) => (
          <a key={l.site} href={l.url} target="_blank" rel="noopener noreferrer" className="btn-glass h-11 px-4 text-sm">
            {l.site} {tr('reviews')} <ExternalLink size={14} aria-hidden /><span className="sr-only">{tr('(opens another site)')}</span>
          </a>
        ))}
      </div>

      <ul className="mt-3 space-y-1.5 text-sm text-ink-900">
        {h.address && <li className="flex gap-2"><MapPin size={16} className="mt-0.5 shrink-0 text-ink-700" aria-hidden />{h.address}</li>}
        {h.hours && <li className="flex gap-2"><Clock size={16} className="mt-0.5 shrink-0 text-ink-700" aria-hidden />{h.hours}</li>}
        {h.rooms && <li className="flex gap-2"><BedDouble size={16} className="mt-0.5 shrink-0 text-ink-700" aria-hidden />{h.rooms} {tr('rooms')}</li>}
        {h.amenities.length > 0 && <li className="text-ink-700">{h.amenities.join(' · ')}</li>}
        {!h.address && !h.phone && !h.email && !h.hours && h.amenities.length === 0 && <li className="text-ink-700">{tr('OpenStreetMap lists no more details for this place. Check the booking sites below.')}</li>}
      </ul>

      <h3 className="mt-4 text-sm font-semibold text-ink-950">{tr('Your dates')}</h3>
      <p className="text-xs text-ink-700">{tr('Used to look up prices and to fill in the booking sites\' search. We do not save them.')}</p>
      <div className="mt-4 grid grid-cols-1 gap-2">
        <div className="min-w-0 text-xs text-ink-700">{tr('Check in')}
          <DateBoxes label={tr('Check in')} className={field} min={today()} value={dates.checkin} onChange={(v) => v && setDates({ ...dates, checkin: v, checkout: v >= dates.checkout ? plusDays(v, 1) : dates.checkout })} />
        </div>
        <div className="min-w-0 text-xs text-ink-700">{tr('Check out')}
          <DateBoxes label={tr('Check out')} className={field} min={plusDays(dates.checkin, 1)} value={dates.checkout} onChange={(v) => v > dates.checkin && setDates({ ...dates, checkout: v })} />
        </div>
        <label className="min-w-0 text-xs text-ink-700">{tr('Guests')}
          <input type="number" inputMode="numeric" min={1} max={10} className={field} value={dates.guests} onChange={(e) => setDates({ ...dates, guests: Math.min(10, Math.max(1, Number(e.target.value) || 1)) })} />
        </label>
      </div>

      <LivePrices h={h} dates={dates} />

      <h3 className="mt-4 text-sm font-semibold text-ink-950">{tr('Compare prices on')}</h3>
      <p className="text-xs text-ink-700">{tr('Your dates are filled in. Google Hotels opens around this hotel; the others open its town with your guests too, so look for the hotel in their list.')}</p>
      <ul className="mt-2 grid grid-cols-2 gap-2">
        {links.map((l, i) => (
          <li key={l.site}>
            <a href={l.url} target="_blank" rel="noopener noreferrer" className={`flex h-12 items-center justify-center gap-1.5 rounded-[12px] text-[15px] font-medium ${i === 0 ? 'btn-primary' : 'btn-glass'}`}>
              {l.site} <ExternalLink size={14} aria-hidden />
              <span className="sr-only">{tr('(opens another site)')}</span>
            </a>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-ink-700">{tr('Set the guests on Google Hotels yourself. Booking.com opens with the cheapest first.')}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          className={`btn-glass h-11 px-4 text-sm ${copied ? 'pulse-confirm' : ''}`}
          onClick={() => {
            // Opened from a tour: go back to that tour's chat with the place typed in the message box (the chat is
            // end-to-end encrypted, so you press send there). Otherwise the phone's share sheet, else copy.
            const text = `${h.name}${h.address ? `, ${h.address}` : ''} (${place}). Map: https://www.openstreetmap.org/?mlat=${h.lat}&mlon=${h.lng}#map=18/${h.lat}/${h.lng}`
            setShareErr('')
            if (tourId) return navigate(`/events/${tourId}?share=${encodeURIComponent(text)}`)
            if (navigator.share) return void navigator.share({ title: h.name, text }).catch(() => {})
            navigator.clipboard.writeText(text).then(
              () => (setCopied(true), setTimeout(() => setCopied(false), 2000)),
              () => setShareErr('Could not copy. Press and hold the address on the map to copy it.'),
            )
          }}
        >
          <span className="icon-swap" aria-hidden><Share2 size={14} data-on={copied ? undefined : ''} /><Check size={14} data-on={copied ? '' : undefined} /></span> {copied ? tr('Copied') : tourId ? tr('Send to the tour chat') : tr('Share this place')}
        </button>
      </div>
      {shareErr && <p role="alert" className="mt-2 px-1 text-xs text-urgent">{shareErr}</p>}
      <p className="mt-2 px-1 text-xs text-ink-700">{tr('Map ©')} <a className="underline" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">{tr('OpenStreetMap contributors')}</a> · <a className="underline" href="https://openfreemap.org" target="_blank" rel="noopener noreferrer">{tr('OpenFreeMap')}</a> {tr('· OpenMapTiles')}</p>
    </section>
  )
}
