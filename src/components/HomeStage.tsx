// The top of Home on phones (owner, 2 Jan 2027): one picture for each part of the app (stage/scenes.ts), with the part's name
// and Open on its panel. The pictures change by themselves, with a swipe or with the small icons below, and fold into each
// other like cloth (lib/fold.ts). Over them: the greeting, a line that belongs to the part, and the temperature.
// The pictures lie on a canvas; all words are real text above it.
import { createElement, useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type PointerEvent } from 'react'
import { Link } from 'react-router'
import { ArrowRight, Cloud, CloudFog, CloudLightning, CloudMoon, CloudRain, CloudSun, MapPin, Moon, Pause, Play, Sun, type LucideIcon } from 'lucide-react'
import { openAssistant } from './Assistant'
import { PARTS } from './navItems'
import { LOOKS, STAGE_H, leftEdge, mix, scene, tones, type SceneId } from './stage/scenes'
import { useMedia } from '../hooks/useMedia'
import { useSession } from '../hooks/useSession'
import { drawFade, drawFold } from '../lib/fold'
import { num, t } from '../lib/i18n'
import { loadPlaces } from '../lib/places'
import { locationState, weatherHere, type Weather } from '../lib/weather'
import './stage/stage.css'

// the same order as PARTS
const IDS: SceneId[] = ['help', 'games', 'events', 'jobs', 'tolet', 'ai', 'points']
const LINES: Record<SceneId, string> = {
  help: 'Someone near you could use a hand',
  games: 'Five spare minutes? Play a round',
  events: 'Good trips start with one message',
  jobs: 'Work and tuition, close to home',
  tolet: 'Your next room may be one lane over',
  ai: 'Stuck on something? Just ask',
  points: 'Every bit of help you give counts',
}
const STAY = 7000 // how long a picture stays; after a choice by hand 15 s
const FOLD = 900
const PAUSED = 'hm-stage-paused'

const watchTheme = (changed: () => void) => {
  const o = new MutationObserver(changed)
  o.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
  return () => o.disconnect()
}
const isDark = () => document.documentElement.dataset.theme === 'dark'
const next = (i: number, by: number) => (i + by + IDS.length) % IDS.length

export function HomeStage({ hello }: { hello: string }) {
  const [at, setAt] = useState(0) // the picture that is shown, and its words
  const [paused, setPaused] = useState(() => localStorage.getItem(PAUSED) === '1')
  const dark = useSyncExternalStore(watchTheme, isDark)
  const calm = useMedia('(prefers-reduced-motion: reduce)')
  const box = useRef<HTMLElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const words = useRef<HTMLDivElement>(null)
  const line = useRef<HTMLParagraphElement>(null)
  const pictures = useRef(new Map<string, Promise<HTMLCanvasElement>>())
  const size = useRef({ w: 0, above: 0, px: 1 })
  const fold = useRef<{ from: number; to: number; dir: 1 | -1; p: number; a?: HTMLCanvasElement; b?: HTMLCanvasElement } | null>(null)
  const frame = useRef(0)
  const rest = useRef(STAY)
  const [left, setLeft] = useState(0)

  /** a scene as a picture of the right size, made once */
  const picture = useCallback((i: number) => {
    const { w, above, px } = size.current
    const key = `${i} ${w} ${above} ${px} ${isDark()}`
    const have = pictures.current.get(key)
    if (have) return have
    const made = (async () => {
      const img = new Image()
      img.src = `data:image/svg+xml,${encodeURIComponent(scene(IDS[i], isDark(), w, above))}`
      await img.decode()
      const c = document.createElement('canvas')
      c.width = Math.round(w * px)
      c.height = Math.round((STAGE_H + above) * px)
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
      return c
    })()
    pictures.current.set(key, made)
    if (pictures.current.size > IDS.length) pictures.current.delete(pictures.current.keys().next().value!)
    return made
  }, [])

  const shownAt = useRef(at)
  /** draws how far the fold is, and lets the words of the one fade out and of the other fade in */
  const draw = useCallback((p: number) => {
    const f = fold.current, c = canvas.current
    if (!f || !c) return
    f.p = p
    const g = c.getContext('2d')!
    if (f.a && f.b) {
      if (calm) drawFade(g, f.a, f.b, p)
      else drawFold(g, f.a, f.b, p, f.dir, c.width, c.height, size.current.px)
    }
    const shown = p < 0.5 ? f.from : f.to
    if (shown !== shownAt.current) setAt((shownAt.current = shown))
    const clear = String(Math.max(0, p < 0.5 ? 1 - p * 4 : p * 4 - 3))
    for (const el of [words.current, line.current]) if (el) el.style.opacity = clear
  }, [calm])

  const begin = useCallback((to: number, dir: 1 | -1) => {
    const f = { from: shownAt.current, to, dir, p: 0 } as NonNullable<typeof fold.current>
    fold.current = f
    void Promise.all([picture(f.from), picture(to)]).then(([a, b]) => ((f.a = a), (f.b = b)), () => undefined)
    return f
  }, [picture])

  /** the fold runs on by itself to its end (1) or back to its start (0) */
  const finish = useCallback((goal: 0 | 1) => {
    cancelAnimationFrame(frame.current)
    const f = fold.current
    if (!f) return
    const start = f.p, long = Math.max(220, (calm ? 300 : FOLD) * Math.abs(goal - start))
    const waitUntil = performance.now() + 1500
    let since = 0
    const step = (now: number) => {
      if (fold.current !== f) return
      if (!f.b && !since && now < waitUntil) return void (frame.current = requestAnimationFrame(step)) // the picture is still being made
      since ||= now
      const x = Math.min(1, (now - since) / long)
      const eased = start > 0 ? 1 - (1 - x) ** 3 : x < 0.5 ? 2 * x * x : 1 - (2 - 2 * x) ** 2 / 2 // after a finger it goes on at speed
      draw(start + (goal - start) * eased)
      if (x < 1) frame.current = requestAnimationFrame(step)
      else fold.current = null
    }
    frame.current = requestAnimationFrame(step)
  }, [calm, draw])

  const go = useCallback((to: number, dir?: 1 | -1) => {
    if (fold.current || to === shownAt.current) return
    begin(to, dir ?? (to > shownAt.current ? 1 : -1))
    finish(1)
  }, [begin, finish])
  const choose = (to: number, dir?: 1 | -1) => ((rest.current = 15_000), go(to, dir))

  // the canvas in the size of the window, and the picture on it; again when the window or the theme changes
  useLayoutEffect(() => {
    const el = box.current, c = canvas.current
    if (!el || !c) return
    let gone = false
    const fit = () => {
      const w = el.clientWidth, above = el.clientHeight - STAGE_H, px = Math.min(3, devicePixelRatio || 1)
      size.current = { w, above, px }
      setLeft(leftEdge(w))
      cancelAnimationFrame(frame.current)
      fold.current = null
      for (const x of [words.current, line.current]) if (x) x.style.opacity = '1'
      void picture(shownAt.current).then((p) => {
        if (gone || size.current.w !== w || fold.current) return
        c.width = p.width
        c.height = p.height
        c.getContext('2d')!.drawImage(p, 0, 0)
        void picture(next(shownAt.current, 1)).catch(() => undefined) // ready for the first fold
      }, () => undefined)
    }
    const o = new ResizeObserver(fit)
    o.observe(el)
    return () => {
      gone = true
      o.disconnect()
      cancelAnimationFrame(frame.current)
      fold.current = null
    }
  }, [picture, dark])

  // by itself: only when somebody can see it and nobody is busy with it
  const held = useRef(false)
  const still = paused || calm
  useEffect(() => {
    if (still) return
    let timer = 0
    const wait = (ms: number) => void (timer = window.setTimeout(turn, ms))
    const turn = () => {
      const el = box.current
      const busy = !el || document.hidden || held.current || fold.current || el.getBoundingClientRect().bottom < 160 || el.querySelector(':focus-visible') || document.querySelector('dialog[open], [role="dialog"], [role="menu"]')
      if (busy) return wait(1000)
      go(next(shownAt.current, 1), 1)
    }
    wait(rest.current)
    rest.current = STAY
    void picture(next(at, 1)).catch(() => undefined)
    return () => window.clearTimeout(timer)
  }, [at, still, go, picture])

  // a finger folds it itself
  const from = useRef<{ id: number; x: number; y: number; t: number; moving: boolean } | null>(null)
  const swiped = useRef(false)
  function move(e: PointerEvent<HTMLElement>) {
    const f = from.current
    if (f?.id !== e.pointerId) return
    const dx = e.clientX - f.x
    if (!f.moving) {
      if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(e.clientY - f.y)) return
      if (fold.current) return void (from.current = null) // one is still running
      f.moving = swiped.current = true
      e.currentTarget.setPointerCapture(e.pointerId)
      begin(next(shownAt.current, dx < 0 ? 1 : -1), dx < 0 ? 1 : -1)
    }
    const g = fold.current
    if (g) draw(Math.min(0.98, Math.max(0, (-dx * g.dir) / (size.current.w * 0.9))))
  }
  function end(e: PointerEvent<HTMLElement>) {
    const f = from.current
    if (f?.id !== e.pointerId) return
    from.current = null
    held.current = false
    const g = fold.current
    if (!f.moving || !g) return
    const quick = (-(e.clientX - f.x) * g.dir) / Math.max(1, e.timeStamp - f.t) > 0.35
    const on = e.type === 'pointerup' && (g.p > 0.35 || (quick && g.p > 0.04))
    rest.current = 15_000
    finish(on ? 1 : 0)
  }

  const id = IDS[at], part = PARTS[at], look = LOOKS[id], tone = tones(id, dark)
  const inner = (
    <>
      <span className="stage-name">{t(part.label)}</span>
      <span className="stage-open">{t('Open')} <ArrowRight size={18} aria-hidden /></span>
    </>
  )
  const panel = { className: 'stage-panel', 'data-at': id, draggable: false }
  return (
    <section
      ref={box}
      aria-label={t('Parts of Haatmilao')}
      className="home-stage"
      style={{ '--sky': tone.sky, '--ink': look.ink, '--button': look.button, '--on': look.on, '--left': `${-left}px`, '--lit': mix(look.colour, '#ffffff', 0.9) } as React.CSSProperties}
      onPointerDown={(e) => {
        if (!e.isPrimary || e.button) return
        swiped.current = false
        held.current = true
        from.current = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp, moving: false }
      }}
      onPointerMove={move}
      onPointerUp={end}
      onPointerCancel={end}
      onClickCapture={(e) => {
        if (!swiped.current || !e.detail) return // detail 0: the keyboard
        swiped.current = false
        e.preventDefault()
        e.stopPropagation()
      }}
    >
      <canvas ref={canvas} aria-hidden />
      <header className="stage-head">
        <h1>{hello}</h1>
        <Temperature />
        <p ref={line}>{t(LINES[id])}</p>
      </header>
      <div ref={words}>
        {part.to === '#ai' ? <button type="button" onClick={openAssistant} {...panel}>{inner}</button> : <Link to={part.to} {...panel}>{inner}</Link>}
      </div>
      <div className="stage-row">
        {PARTS.map((p, i) => (
          <button key={p.to} type="button" aria-label={t(p.label)} aria-pressed={i === at} onClick={() => choose(i)}>
            <span><p.icon size={20} strokeWidth={1.9} aria-hidden /></span>
          </button>
        ))}
        {!calm && (
          <button type="button" aria-label={paused ? t('Let the pictures change') : t('Stop the pictures')} onClick={() => (localStorage.setItem(PAUSED, paused ? '0' : '1'), setPaused(!paused))}>
            <span>{paused ? <Play size={18} fill="currentColor" aria-hidden /> : <Pause size={18} fill="currentColor" aria-hidden />}</span>
          </button>
        )}
      </div>
    </section>
  )
}

function iconOf(code: string): LucideIcon {
  const night = code.endsWith('_night')
  if (code.includes('thunder')) return CloudLightning
  if (/rain|sleet|snow/.test(code)) return CloudRain
  if (code.startsWith('fog')) return CloudFog
  if (code.startsWith('clearsky') || code.startsWith('fair')) return night ? Moon : Sun
  if (code.startsWith('partly')) return night ? CloudMoon : CloudSun
  return Cloud
}

const SkyIcon = ({ sky }: { sky: string }) => createElement(iconOf(sky), { size: 18, strokeWidth: 1.9, 'aria-hidden': true })

/** "24° Dhaka". While it is the profile's city and not the phone's place, a tap asks for the place. */
function Temperature() {
  const city = useSession().privateProfile?.city
  const [w, setW] = useState<Weather | null>(null)
  const [note, setNote] = useState('')
  const load = useCallback(async (ask = false) => setW(await weatherHere(await loadPlaces(), city, ask)), [city])
  useEffect(() => {
    let live = true
    const again = () => document.visibilityState === 'visible' && void loadPlaces().then((p) => weatherHere(p, city)).then((x) => live && setW(x))
    again()
    document.addEventListener('visibilitychange', again) // back in the app after some hours
    return () => {
      live = false
      document.removeEventListener('visibilitychange', again)
    }
  }, [city])
  useEffect(() => {
    if (!note) return
    const timer = setTimeout(() => setNote(''), 6000)
    return () => clearTimeout(timer)
  }, [note])
  if (!w) return null
  const inner = (
    <>
      <b><SkyIcon sky={w.sky} /> {num(w.c)}°</b>
      {w.town && <span>{!w.exact && <MapPin size={12} aria-hidden />}{t(w.town)}</span>}
    </>
  )
  const say = `${num(w.c)}° ${t(w.town)}`
  return w.exact ? (
    <div className="stage-temp" role="img" aria-label={say}>{inner}</div>
  ) : (
    <>
      <button
        type="button"
        className="stage-temp"
        aria-label={`${say}. ${t('Show the temperature where I am')}`}
        onClick={async () => {
          await load(true)
          if ((await locationState()) === 'denied') setNote(t('Location is blocked. Allow it in Settings, Permissions.'))
        }}
      >
        {inner}
      </button>
      {note && <p role="status" className="stage-note">{note}</p>}
    </>
  )
}
