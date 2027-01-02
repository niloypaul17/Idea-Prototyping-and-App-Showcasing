// A story on its 9:16 stage: the photo or video with its filter, and the words and stickers placed on it.
// The editor and the viewer both use this, so what you place is what people see. Places are saved as fractions
// of the stage and sizes in cqw (percent of the stage width), so every screen matches. What the stage leaves free is
// filled with a soft, blurred copy of the picture.
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from 'react'
import { BookOpen, Bus, CalendarDays, Camera, CloudRain, Coffee, Expand, Flower2, Gamepad2, HandHeart, Heart, House, MapPin, Medal, MoonStar, Music, NotebookPen, PartyPopper, Rocket, Shrink, Sunrise, Trash2, TrafficCone, Users, Utensils, Volleyball } from 'lucide-react'
import { TEXT_COLOURS, filterCss, pullToMiddle, twoFingers, type Extras, type Overlay, type Tagged } from '../../lib/extras'
import { LiveCard, isLive, placeOf } from './StoryLive'
import { PenArt } from './StoryTools'
import { PartsPlayer, type Piece } from './PartsPlayer'
import './stories.css'
import { t as tr } from '../../lib/i18n'

export const STICKER_ART: Record<string, { icon: typeof Coffee; word: string; move: string }> = {
  'lets-go': { icon: Rocket, word: "Let's go", move: 'st-fly' },
  study: { icon: BookOpen, word: 'Study time', move: 'st-bob' },
  food: { icon: Utensils, word: 'Food', move: 'st-wiggle' },
  game: { icon: Gamepad2, word: 'Game on', move: 'st-wiggle' },
  tea: { icon: Coffee, word: 'Cha break', move: 'st-bob' },
  rain: { icon: CloudRain, word: 'Rainy day', move: 'st-bob' },
  happy: { icon: PartyPopper, word: 'So happy', move: 'st-beat' },
  help: { icon: HandHeart, word: 'Need a hand', move: 'st-beat' },
  morning: { icon: Sunrise, word: 'Good morning', move: 'st-rise' },
  night: { icon: MoonStar, word: 'Good night', move: 'st-swing' },
  thanks: { icon: Heart, word: 'Thank you', move: 'st-beat' },
  'best-wishes': { icon: Flower2, word: 'Best wishes', move: 'st-turn' },
  exam: { icon: NotebookPen, word: 'Exam week', move: 'st-shake' },
  'on-the-way': { icon: Bus, word: 'On the way', move: 'st-drive' },
  cricket: { icon: Medal, word: 'Cricket today', move: 'st-hop' },
  football: { icon: Volleyball, word: 'Football today', move: 'st-hop' },
  music: { icon: Music, word: 'Listening', move: 'st-swing' },
  photo: { icon: Camera, word: 'No filter', move: 'st-snap' },
  jam: { icon: TrafficCone, word: 'Stuck in a jam', move: 'st-shake' },
  home: { icon: House, word: 'Home at last', move: 'st-rise' },
}

export function OverlayArt({ o, extras, tagged }: { o: Overlay; extras?: Extras; tagged?: Tagged[] }) {
  if (isLive(o)) return <LiveCard o={o} />
  if (o.t === 'pen') return null // drawn once for the whole stage, under the rest
  if (o.t === 'text') {
    const dark = o.c === 'ink' || o.c === 'teal'
    return <span className={`st-text st-f-${o.f ?? 'plain'}`} style={{ '--ink': TEXT_COLOURS[o.c ?? 'white'] ?? '#fff', '--under': dark ? '#fff' : '#08090b' } as CSSProperties}>{o.v}</span>
  }
  if (o.t === 'sticker') {
    const s = STICKER_ART[o.v ?? '']
    return s ? <span className={`st-badge st-sticker ${s.move}`}><s.icon size="1.3em" aria-hidden /> {tr(s.word)}</span> : null
  }
  const [Icon, label] =
    o.t === 'location' ? [MapPin, o.v || extras?.location] : o.t === 'event' ? [CalendarDays, extras?.event?.title] : [Users, tagged?.map((t) => t.name.split(' ')[0]).join(', ')]
  return label ? <span className="st-badge"><Icon size="1em" aria-hidden /> {label}</span> : null
}

/** Give it `key={url}`: it starts new with every file. */
export function StoryStage({ url, natural = false, pieces, video, art, muted = false, speed = 1, span, extras, tagged, onShown, onBlocked, onVideoEnd, onBroken, onFit, onDrag, onBin, selected, onSelect, over, children }: {
  url: string
  natural?: boolean // the stage has the shape of the picture itself: the photos of a post
  pieces?: Piece[] // a long video that lies in several files
  video: boolean
  art?: ReactNode // drawn instead of the photo: the editor's layout of several photos
  muted?: boolean
  speed?: number
  span?: { from: number; len: number } // only this stretch of the video is shown (editor)
  extras?: Extras
  tagged?: Tagged[]
  onShown?: () => void // the picture is on the screen
  onBlocked?: () => void // this phone does not start a video with sound by itself; it plays without
  onVideoEnd?: () => void
  onBroken?: () => void // this browser cannot open the file
  onFit?: (fit: 'fill' | 'whole') => void // editor only, like the ones below
  onDrag?: (i: number, to: Partial<Overlay>) => void // moved with one finger, or made bigger and turned with two
  onBin?: (i: number) => void
  over?: ReactNode // lies on the stage: the pen
  selected?: number
  onSelect?: (i: number) => void
  children?: ReactNode // more buttons in the corner
}) {
  const back = useRef<HTMLCanvasElement>(null)
  const film = useRef<HTMLVideoElement>(null)
  const [ratio, setRatio] = useState(0) // width by height of the file; 0: not loaded yet
  // upright photos lose only a little at the sides, so they fill the stage; wide ones and screenshots are shown whole
  const fit = natural ? 'whole' : extras?.fit ?? (ratio >= 0.5 && ratio <= 0.8 ? 'fill' : 'whole')
  const filter = filterCss(extras?.filter)
  const media = { className: `size-full ${fit === 'fill' ? 'object-cover' : 'object-contain'}`, style: { filter, opacity: ratio ? 1 : 0 } }
  // a tiny picture, stretched: far cheaper for a phone than blurring the photo or video itself
  const paint = (el: HTMLImageElement | HTMLVideoElement) => {
    const c = back.current
    c?.getContext('2d')?.drawImage(el, 0, 0, c.width, c.height)
  }
  const begin = (v: HTMLVideoElement) => {
    if (v.videoWidth === 0) return onBroken?.()
    setRatio(v.videoWidth / v.videoHeight)
    onShown?.()
    void v.play().catch(() => {
      v.muted = true
      onBlocked?.()
      void v.play().catch(() => undefined)
    })
  }
  // a file from this phone can be ready before React listens for it: then onLoadedMetadata never comes
  useEffect(() => {
    if (film.current?.readyState) begin(film.current)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(() => {
    if (film.current) film.current.playbackRate = speed
  }, [speed])
  const within = (v: HTMLVideoElement) => {
    if (span && (v.currentTime < span.from - 0.3 || v.currentTime >= span.from + span.len)) v.currentTime = span.from
  }
  // Fingers on the stage. The first one on a thing moves it; a second one anywhere makes it bigger and turns it, so small
  // things can be used too. Without a thing under them, two fingers work on the chosen one.
  const stage = useRef<HTMLDivElement>(null)
  const touch = useRef<{ i: number; fingers: Map<number, { x: number; y: number }>; from?: { o: Overlay; x: number; y: number; two?: [{ x: number; y: number }, { x: number; y: number }] } } | null>(null)
  const [help, setHelp] = useState<{ midX: boolean; midY: boolean; bin: boolean } | null>(null) // the lines and the bin, while something moves
  const things = extras?.overlays ?? []
  const pair = (m: Map<number, { x: number; y: number }>) => [...m.values()].slice(0, 2) as [{ x: number; y: number }, { x: number; y: number }]
  /** a finger came or went: go on from how it is now */
  function anchor() {
    const now = touch.current!
    if (!now.fingers.size || !things[now.i]) return void (now.from = undefined)
    const [a, b] = pair(now.fingers)
    now.from = { o: things[now.i], x: b ? (a.x + b.x) / 2 : a.x, y: b ? (a.y + b.y) / 2 : a.y, two: b && [a, b] }
  }
  function down(e: PointerEvent<HTMLElement>) {
    if (!onDrag || over) return // the pen has the stage
    const hit = (e.target as HTMLElement).closest<HTMLElement>('[data-at]')
    touch.current ??= { i: hit ? Number(hit.dataset.at) : -1, fingers: new Map() }
    const now = touch.current
    if (hit && now.i < 0) now.i = Number(hit.dataset.at)
    now.fingers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (now.i < 0 && now.fingers.size === 2 && !art && selected !== undefined && things[selected]) now.i = selected
    if (now.i < 0) return
    if (hit && now.fingers.size === 1) onSelect?.(now.i)
    e.currentTarget.setPointerCapture(e.pointerId)
    anchor()
  }
  function moved(e: PointerEvent<HTMLElement>) {
    const now = touch.current
    if (!now?.fingers.has(e.pointerId)) return
    now.fingers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (!now.from || now.i < 0) return
    const box = stage.current!.getBoundingClientRect(), { o, two } = now.from
    const [a, b] = pair(now.fingers)
    const mid = b ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } : a
    if (!two && Math.hypot(mid.x - now.from.x, mid.y - now.from.y) < 4 && !help) return // a tap is not a move
    const to = pullToMiddle(o.x + (mid.x - now.from.x) / box.width, o.y + (mid.y - now.from.y) / box.height)
    onDrag?.(now.i, { x: to.x, y: to.y, ...(two && b ? twoFingers(o, two, [a, b]) : {}) })
    setHelp({ midX: to.midX, midY: to.midY, bin: !two && overBin(mid, natural ? stage.current!.parentElement!.getBoundingClientRect() : box) })
  }
  const overBin = (p: { x: number; y: number }, box: DOMRect) => Math.hypot(p.x - (box.left + box.width / 2), p.y - (box.bottom - 38)) < 40
  function up(e: PointerEvent<HTMLElement>) {
    const now = touch.current
    if (!now?.fingers.delete(e.pointerId)) return
    if (now.fingers.size) return anchor()
    touch.current = null
    setHelp(null)
    if (help?.bin && e.type === 'pointerup') onBin?.(now.i)
  }
  const drawing = things.find((o) => o.t === 'pen')?.p
  const bin = help && onBin && <span className={`st-bin ${help.bin ? 'is-over' : ''}`} aria-hidden><Trash2 size={20} /></span>
  return (
    <div className="st-room">
      {!art && <canvas ref={back} width={18} height={32} className="st-back" style={{ filter: `blur(14px) brightness(0.6) ${filter ?? ''}` }} aria-hidden />}
      <div ref={stage} className="st-stage" style={natural && ratio ? { width: `min(100cqw, 100cqh * ${ratio})`, aspectRatio: ratio } : undefined} onPointerDown={down} onPointerMove={moved} onPointerUp={up} onPointerCancel={up}>
      {art ?? (video && pieces ? (
        <PartsPlayer pieces={pieces} muted={muted} speed={speed} label={tr('Story video')} className={media.className} style={media.style} onFirst={begin} onPaint={paint} onEnd={onVideoEnd} onBroken={onBroken} />
      ) : video ? (
        <video ref={film} src={url} playsInline onLoadedMetadata={(e) => begin(e.currentTarget)} onLoadedData={(e) => paint(e.currentTarget)} onTimeUpdate={(e) => (within(e.currentTarget), paint(e.currentTarget))} onError={onBroken} muted={muted} loop={Boolean(onDrag)} onEnded={onVideoEnd} {...media} aria-label={tr('Story video')} />
      ) : (
        <img src={url} alt={tr('Story')} onLoad={(e) => (setRatio(e.currentTarget.naturalWidth / e.currentTarget.naturalHeight), paint(e.currentTarget), onShown?.())} onError={onBroken} {...media} />
      ))}
      {drawing && <PenArt lines={drawing} />}
      {things.map((o, i) => {
        if (o.t === 'pen' || (!onDrag && isLive(o))) return null // the viewer has its own layer for what people use
        const at = placeOf(o)
        return onDrag ? (
          <button
            key={i}
            type="button"
            data-at={i}
            aria-label={tr('Placed {t}. Drag, or use the arrow keys, to move it', { t: o.t })}
            aria-pressed={selected === i}
            className={`st-placed st-movable ${selected === i ? 'is-on' : ''}`}
            style={at}
            onClick={() => onSelect?.(i)}
            onKeyDown={(e) => {
              const d = { ArrowLeft: [-0.03, 0], ArrowRight: [0.03, 0], ArrowUp: [0, -0.02], ArrowDown: [0, 0.02] }[e.key]
              if (d) (e.preventDefault(), onDrag(i, { x: o.x + d[0], y: o.y + d[1] }))
            }}
          >
            <OverlayArt o={o} extras={extras} tagged={tagged} />
          </button>
        ) : (
          <div key={i} className="st-placed" style={at}>
            <OverlayArt o={o} extras={extras} tagged={tagged} />
          </div>
        )
      })}
      {help?.midX && <span className="st-mid" aria-hidden />}
      {help?.midY && <span className="st-mid is-flat" aria-hidden />}
      {!natural && bin}
      {over}
      {(children || onFit) && (
        <div className="st-tools">
          {children}
          {onFit && !art && ratio > 0 && Math.abs(ratio - 9 / 16) > 0.01 && (
            <button type="button" onClick={() => onFit(fit === 'fill' ? 'whole' : 'fill')} aria-label={fit === 'fill' ? tr('Show all of it') : tr('Fill the screen')}>
              {fit === 'fill' ? <Shrink size={20} aria-hidden /> : <Expand size={20} aria-hidden />}
            </button>
          )}
        </div>
      )}
      </div>
      {natural && bin /* under a wide photo, not on it: its lower part must stay free for words */}
    </div>
  )
}
