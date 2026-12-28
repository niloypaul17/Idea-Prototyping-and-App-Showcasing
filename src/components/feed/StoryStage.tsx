// A story on its 9:16 stage: the photo or video with its filter, and the words and stickers placed on it.
// The editor and the viewer both use this, so what you place is what people see. Places are saved as fractions
// of the stage and sizes in cqw (percent of the stage width), so every screen matches. What the stage leaves free is
// filled with a soft, blurred copy of the picture.
import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { BookOpen, CloudRain, Coffee, Expand, Gamepad2, HandHeart, MapPin, PartyPopper, Shrink, Utensils, Users, CalendarDays, Rocket } from 'lucide-react'
import { TEXT_COLOURS, filterCss, type Extras, type Overlay, type Tagged } from '../../lib/extras'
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
}

export function OverlayArt({ o, extras, tagged }: { o: Overlay; extras?: Extras; tagged?: Tagged[] }) {
  if (o.t === 'text') return <span className="st-text" style={{ color: TEXT_COLOURS[o.c ?? 'white'] ?? '#fff', textShadow: o.c === 'ink' ? '0 0 6px #fff' : '0 0 6px rgb(0 0 0 / 0.7)' }}>{o.v}</span>
  if (o.t === 'sticker') {
    const s = STICKER_ART[o.v ?? '']
    return s ? <span className={`st-badge st-sticker ${s.move}`}><s.icon size="1.3em" aria-hidden /> {s.word}</span> : null
  }
  const [Icon, label] =
    o.t === 'location' ? [MapPin, o.v || extras?.location] : o.t === 'event' ? [CalendarDays, extras?.event?.title] : [Users, tagged?.map((t) => t.name.split(' ')[0]).join(', ')]
  return label ? <span className="st-badge"><Icon size="1em" aria-hidden /> {label}</span> : null
}

/** Give it `key={url}`: it starts new with every file. */
export function StoryStage({ url, pieces, video, art, muted = false, extras, tagged, onShown, onBlocked, onVideoEnd, onBroken, onFit, onDrag, selected, onSelect, children }: {
  url: string
  pieces?: Piece[] // a long video that lies in several files
  video: boolean
  art?: ReactNode // drawn instead of the photo: the editor's layout of several photos
  muted?: boolean
  extras?: Extras
  tagged?: Tagged[]
  onShown?: () => void // the picture is on the screen
  onBlocked?: () => void // this phone does not start a video with sound by itself; it plays without
  onVideoEnd?: () => void
  onBroken?: () => void // this browser cannot open the file
  onFit?: (fit: 'fill' | 'whole') => void // editor only, like the ones below
  onDrag?: (i: number, x: number, y: number) => void
  selected?: number
  onSelect?: (i: number) => void
  children?: ReactNode // more buttons in the corner
}) {
  const back = useRef<HTMLCanvasElement>(null)
  const film = useRef<HTMLVideoElement>(null)
  const [ratio, setRatio] = useState(0) // width by height of the file; 0: not loaded yet
  // upright photos lose only a little at the sides, so they fill the stage; wide ones and screenshots are shown whole
  const fit = extras?.fit ?? (ratio >= 0.5 && ratio <= 0.8 ? 'fill' : 'whole')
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
  function move(e: PointerEvent<HTMLElement>, i: number) {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
    const box = e.currentTarget.parentElement!.getBoundingClientRect()
    onDrag?.(i, (e.clientX - box.left) / box.width, (e.clientY - box.top) / box.height)
  }
  return (
    <div className="st-room">
      {!art && <canvas ref={back} width={18} height={32} className="st-back" style={{ filter: `blur(14px) brightness(0.6) ${filter ?? ''}` }} aria-hidden />}
      <div className="st-stage">
      {art ?? (video && pieces ? (
        <PartsPlayer pieces={pieces} muted={muted} label={tr('Story video')} className={media.className} style={media.style} onFirst={begin} onPaint={paint} onEnd={onVideoEnd} onBroken={onBroken} />
      ) : video ? (
        <video ref={film} src={url} playsInline onLoadedMetadata={(e) => begin(e.currentTarget)} onLoadedData={(e) => paint(e.currentTarget)} onTimeUpdate={(e) => paint(e.currentTarget)} onError={onBroken} muted={muted} loop={Boolean(onDrag)} onEnded={onVideoEnd} {...media} aria-label={tr('Story video')} />
      ) : (
        <img src={url} alt={tr('Story')} onLoad={(e) => (setRatio(e.currentTarget.naturalWidth / e.currentTarget.naturalHeight), paint(e.currentTarget), onShown?.())} onError={onBroken} {...media} />
      ))}
      {(extras?.overlays ?? []).map((o, i) => {
        const at = { left: `${o.x * 100}%`, top: `${o.y * 100}%`, fontSize: `${o.s * 5}cqw` }
        return onDrag ? (
          <button
            key={i}
            type="button"
            aria-label={tr('Placed {t}. Drag, or use the arrow keys, to move it', { t: o.t })}
            aria-pressed={selected === i}
            className={`st-placed st-movable ${selected === i ? 'is-on' : ''}`}
            style={at}
            onPointerDown={(e) => (e.currentTarget.setPointerCapture(e.pointerId), onSelect?.(i))}
            onPointerMove={(e) => move(e, i)}
            onKeyDown={(e) => {
              const d = { ArrowLeft: [-0.03, 0], ArrowRight: [0.03, 0], ArrowUp: [0, -0.02], ArrowDown: [0, 0.02] }[e.key]
              if (d) (e.preventDefault(), onDrag(i, o.x + d[0], o.y + d[1]))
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
    </div>
  )
}
