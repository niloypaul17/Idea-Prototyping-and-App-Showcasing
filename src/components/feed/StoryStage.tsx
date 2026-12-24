// A story on its 9:16 stage: the photo or video with its filter, and the words and stickers placed on it.
// The editor and the viewer both use this, so what you place is what people see. Places are saved as fractions
// of the stage and sizes in cqw (percent of the stage width), so every screen matches.
import { useState, type PointerEvent, type ReactNode } from 'react'
import { BookOpen, CloudRain, Coffee, Gamepad2, HandHeart, MapPin, PartyPopper, Utensils, Users, CalendarDays, Rocket, VolumeX } from 'lucide-react'
import { TEXT_COLOURS, filterCss, type Extras, type Overlay, type Tagged } from '../../lib/extras'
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

export function StoryStage({ url, video, art, quiet = false, extras, tagged, onVideoEnd, onBroken, onDrag, selected, onSelect, children }: {
  url: string
  video: boolean
  art?: ReactNode // drawn instead of the photo: the editor's layout of several photos
  quiet?: boolean // a song plays instead of the video's own sound
  extras?: Extras
  tagged?: Tagged[]
  onVideoEnd?: () => void
  onBroken?: () => void // this browser cannot open the file
  onDrag?: (i: number, x: number, y: number) => void // editor only
  selected?: number
  onSelect?: (i: number) => void
  children?: ReactNode
}) {
  const style = { filter: filterCss(extras?.filter) }
  const [silent, setSilent] = useState<HTMLVideoElement | null>(null)
  // iPhones refuse to start a video with sound by itself: then it starts without, and a button brings the sound back
  const begin = (v: HTMLVideoElement) => {
    if (v.videoWidth === 0) return onBroken?.()
    void v.play().catch(() => {
      v.muted = true
      setSilent(v)
      void v.play().catch(() => undefined)
    })
  }
  function move(e: PointerEvent<HTMLElement>, i: number) {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
    const box = e.currentTarget.parentElement!.getBoundingClientRect()
    onDrag?.(i, (e.clientX - box.left) / box.width, (e.clientY - box.top) / box.height)
  }
  return (
    <div className="st-stage">
      {art ?? (video ? (
        <video key={url} src={url} playsInline onLoadedMetadata={(e) => begin(e.currentTarget)} onError={onBroken} muted={quiet || Boolean(onDrag)} loop={Boolean(onDrag)} onEnded={onVideoEnd} className="size-full object-contain" style={style} aria-label={tr('Story video')} />
      ) : (
        <img src={url} alt={tr('Story')} onError={onBroken} className="size-full object-contain" style={style} />
      ))}
      {silent?.isConnected && (
        <button type="button" onClick={(e) => {
          const v = e.currentTarget.parentElement?.querySelector('video')
          if (v) v.muted = false
          setSilent(null)
        }} className="st-sound"><VolumeX size={18} aria-hidden /> {tr('Turn sound on')}</button>
      )}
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
      {children}
    </div>
  )
}
