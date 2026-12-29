// The photos and videos of a post in the look its author chose (LOOKS in lib/extras.ts). Used in the feed and, with the
// files still on the phone, as the preview while writing the post. A tap opens them over the whole screen.
// Nothing is cut (owner, 25 Dec): every photo keeps its own shape, and the room beside a tall one is filled with a soft copy
// of it. Only the shapes an author picks (Ribbon, Kite, Pile...) cut, because that is what they are.
import { Film, GalleryHorizontalEnd, Images, LayoutGrid, MapPin, Play, StickyNote, Ticket } from 'lucide-react'
import { useState, type CSSProperties, type ReactNode } from 'react'
import { LAYOUTS, MAX_IN_LAYOUT, boxOf, clipOf, rows, shapes, type LayoutId } from '../../lib/shapes'
import { filterCss, type Dress } from '../../lib/extras'
import { num, t } from '../../lib/i18n'
import { CannotPlay } from './CannotPlay'
import { DressArt } from './DressArt'
import { PartsPlayer, type Piece } from './PartsPlayer'
import './looks.css'

/** small: the first picture of a video; w, h: the size, when it is known before the file is there; pieces: a long video */
export type Shown = { key: string; kind: 'photo' | 'video'; url?: string; small?: string; place?: string; hd?: boolean; w?: number; h?: number; pieces?: Piece[]; dress?: Dress }
const TALL = 1.25 // height of the sheet divided by its width
const isLayout = (look: string): look is LayoutId => LAYOUTS.some((l) => l.id === look)

/** `quiet`: the preview of a post whose videos go up without their sound */
export function MediaLook({ media, look = '', filter, quiet, onOpen }: { media: Shown[]; look?: string; filter?: string; quiet?: boolean; onOpen?: (i: number) => void }) {
  const [sizes, setSizes] = useState<Record<string, number>>({}) // files without a known size are measured when they arrive
  const whole = (m: Shown) => (m.w && m.h ? m.w / m.h : sizes[m.key])
  const ratio = (m: Shown) => Math.min(4, Math.max(0.4, whole(m) ?? 1))
  const measure = (m: Shown) => (w: number, h: number) => !(m.w && m.h) && w > 0 && h > 0 && sizes[m.key] !== w / h && setSizes((all) => ({ ...all, [m.key]: w / h }))
  if (media.length === 1) return <One m={media[0]} look={look} ratio={ratio(media[0])} whole={whole(media[0])} onSize={measure(media[0])} filter={filter} quiet={quiet} onOpen={onOpen} />
  const most = look === 'pile' ? 4 : isLayout(look) ? MAX_IN_LAYOUT : look ? media.length : 5
  const more = media.length - most
  const tile = (m: Shown, i: number, className = '', style?: CSSProperties, place = true) => (
    <button key={m.key} type="button" onClick={() => onOpen?.(i)} aria-label={`${m.kind === 'video' ? t('Open the video') : t('Open the photo')} ${num(i + 1)}${m.place ? `, ${m.place}` : ''}`} className={`look-tile ${className}`} style={style}>
      <Picture m={m} filter={filterCss(m.dress?.filter) ?? filter} onSize={measure(m)} />
      <DressArt dress={m.dress} ratio={whole(m)} cover={className !== 'is-whole'} />
      {i === most - 1 && more > 0 && <span className="look-more">+{num(more)}</span>}
      {place && m.place && <Place name={m.place} />}
    </button>
  )

  if (isLayout(look)) {
    const cut = shapes(look, media.length, TALL)
    return (
      <div className="look-sheet">
        {cut.map((s, i) => {
          const b = boxOf(s)
          const at = { left: `${b.x * 100}%`, top: `${b.y * 100}%`, width: `${b.w * 100}%`, height: `${b.h * 100}%` }
          return tile(media[i], i, '', { ...at, clipPath: clipOf(s, b) }, false)
        })}
        {/* over the shapes, so an edge never cuts a name */}
        {cut.map((s, i) => {
          const b = boxOf(s)
          // Kite and Marigold: the last photo lies in the middle, over the others, so their names go to the outside
          const over = (look === 'kite' || look === 'marigold') && i < cut.length - 1 && cut.length > 2
          const middle = !over && (look === 'kite' || look === 'marigold')
          const x = over ? (b.x + b.w / 2 < 0.45 ? 0.32 : b.x + b.w / 2 > 0.55 ? 0.68 : 0.5) : 0.5
          const y = over && b.y + b.h / 2 < 0.45 ? 0.2 : middle ? 0.5 : 0.8
          return media[i].place && <span key={media[i].key} className="look-spot" style={{ left: `${(b.x + b.w * x) * 100}%`, top: `${(b.y + b.h * y) * 100}%`, maxWidth: `${b.w * (over ? 60 : 80)}%` }}><Place name={media[i].place!} /></span>
        })}
      </div>
    )
  }
  if (look === 'pile')
    return <div className="look-pile">{media.slice(0, most).map((m, i) => tile(m, i, 'look-print', { '--n': i, zIndex: 9 - i } as CSSProperties)).reverse()}</div>
  if (look === 'tape')
    return (
      <div className="look-tape">
        {media.map((m, i) => (
          <figure key={m.key} className="look-print">
            {tile(m, i, '', { aspectRatio: ratio(m) }, false)}
            {m.place && <figcaption><MapPin size={12} aria-hidden /> {m.place}</figcaption>}
          </figure>
        ))}
      </div>
    )
  if (look === 'film')
    return <div className="look-film" tabIndex={0} role="group" aria-label={t('Photos and video')}>{media.map((m, i) => tile(m, i, '', { aspectRatio: ratio(m) }))}</div>
  if (look === 'swipe') {
    // all as big as the tallest, so the row does not jump; a wider photo stands whole in the middle of its own soft copy
    const shape = Math.max(0.7, Math.min(...media.map(ratio)))
    return (
      <div className="look-swipe" style={{ '--r': shape } as CSSProperties} tabIndex={0} role="group" aria-label={t('Photos and video')}>
        {media.map((m, i) => tile(m, i, Math.abs(ratio(m) - shape) > 0.02 ? 'is-whole' : ''))}
      </div>
    )
  }
  const shown = media.slice(0, most)
  const plan = rows(shown.map(ratio))
  const lines = plan.map((n, k) => { const from = plan.slice(0, k).reduce((a, b) => a + b, 0); return shown.slice(from, from + n).map((m, i) => [m, from + i] as const) })
  const high = lines.reduce((sum, l) => sum + 1 / l.reduce((a, [m]) => a + ratio(m), 0), 0) // height of all rows, for a width of 1
  return (
    <div className="look-mosaic" style={{ '--h': high } as CSSProperties}>
      <Soft m={shown[0]} filter={filter} />
      <div>{lines.map((l) => <div key={l[0][1]}>{l.map(([m, i]) => tile(m, i, '', { aspectRatio: ratio(m), flexGrow: ratio(m) }))}</div>)}</div>
    </div>
  )
}

/** a single photo or video, with or without a frame */
function One({ m, look, ratio, whole, onSize, filter: all, quiet, onOpen }: { m: Shown; look: string; ratio: number; whole?: number; onSize: OnSize; filter?: string; quiet?: boolean; onOpen?: (i: number) => void }) {
  const filter = filterCss(m.dress?.filter) ?? all
  const wave = look === 'ribbon' ? { clipPath: clipOf(shapes('ribbon', 2, 1)[0].map(([x, y]) => [x, y * 1.72]), { x: 0, y: 0, w: 1, h: 1 }) } : undefined
  const framed = ['tape', 'film', 'ticket'].includes(look)
  const size = { width: m.w, height: m.h } // keeps the room free until the file is there
  const [broken, setBroken] = useState(false)
  return (
    <figure className={`look-one ${framed ? `look-framed look-${look}-one` : ''}`} style={{ '--r': ratio } as CSSProperties}>
      <div className="look-whole" style={wave}>
        {!framed && <Soft m={m} filter={filter} />}
        {!m.url ? (
          <div className="skeleton w-full" style={{ aspectRatio: ratio, maxHeight: 'var(--tall)' }} aria-hidden />
        ) : m.kind === 'video' && broken ? (
          <CannotPlay urls={m.pieces?.map((p) => p.url) ?? [m.url]} />
        ) : m.kind === 'video' ? (
          <>
            {/* with a first picture the video itself waits for Play; without one an iPhone shows nothing unless a moment is named (#t) */}
            {m.pieces ? <div style={{ aspectRatio: ratio, maxHeight: 'var(--tall)' }}><PartsPlayer pieces={m.pieces} controls poster={m.small} muted={quiet} label={t('Video in the post')} className="size-full" style={{ filter }} onFirst={(v) => onSize(v.videoWidth, v.videoHeight)} onBroken={() => setBroken(true)} /></div> : <video src={m.small ? m.url : `${m.url}#t=0.001`} poster={m.small} preload={m.small ? 'none' : 'metadata'} controls muted={quiet} playsInline {...size} onLoadedMetadata={(e) => (e.currentTarget.videoWidth ? onSize(e.currentTarget.videoWidth, e.currentTarget.videoHeight) : setBroken(true))} onError={() => setBroken(true)} aria-label={t('Video in the post')} style={{ filter }} />}
            <DressArt dress={m.dress} ratio={whole} />
            {m.hd && (
              <button type="button" aria-label={t('Watch in full quality')} onClick={(e) => (e.currentTarget.parentElement?.querySelector('video')?.pause(), onOpen?.(0))} className="look-hd">HD</button>
            )}
          </>
        ) : (
          <button type="button" aria-label={t('Open the photo')} onClick={() => onOpen?.(0)}>
            <img src={m.url} alt={t('Photo in the post')} loading="lazy" {...size} onLoad={(e) => onSize(e.currentTarget.naturalWidth, e.currentTarget.naturalHeight)} style={{ filter }} />
            <DressArt dress={m.dress} ratio={whole} />
          </button>
        )}
        {m.place && m.kind === 'photo' && look !== 'tape' && look !== 'ticket' && <Place name={m.place} />}
      </div>
      {m.place && (look === 'tape' || look === 'ticket') && <figcaption><MapPin size={13} aria-hidden /> {m.place}</figcaption>}
    </figure>
  )
}

type OnSize = (w: number, h: number) => void
function Picture({ m, filter, onSize }: { m: Shown; filter?: string; onSize: OnSize }) {
  if (!m.url) return <span className="skeleton block size-full" aria-hidden />
  const still = m.kind === 'photo' ? m.url : m.small
  return (
    <>
      <Soft m={m} filter={filter} />
      {still ? (
        <img src={still} alt="" loading="lazy" onLoad={(e) => onSize(e.currentTarget.naturalWidth, e.currentTarget.naturalHeight)} style={{ filter }} />
      ) : (
        <video src={`${m.url}#t=0.001`} muted playsInline preload="metadata" tabIndex={-1} aria-hidden onLoadedMetadata={(e) => onSize(e.currentTarget.videoWidth, e.currentTarget.videoHeight)} style={{ filter }} />
      )}
      {m.kind === 'video' && <span className="look-play"><Play size={20} fill="currentColor" aria-hidden /></span>}
    </>
  )
}
/** the same picture, soft, behind the whole one; looks.css shows it only where room is left */
function Soft({ m, filter }: { m: Shown; filter?: string }) {
  const still = m.kind === 'photo' ? m.url : m.small
  return still ? <img src={still} alt="" loading="lazy" aria-hidden className="look-soft" style={{ filter: `blur(18px) brightness(0.72) ${filter ?? ''}` }} /> : null
}
const Place = ({ name }: { name: string }) => <span className="look-place"><MapPin size={12} aria-hidden /> <span>{name}</span></span>

/** a small drawing of a look, for the row of choices */
export function LookIcon({ look, count, tall = TALL, size = 26 }: { look: string; count: number; tall?: number; size?: number }): ReactNode {
  if (isLayout(look) && count > 1)
    return (
      <svg viewBox={`-2 -2 104 ${100 * tall + 4}`} height={size} aria-hidden>
        {shapes(look, count, tall).map((s, i) => <polygon key={i} points={s.map(([x, y]) => `${x * 100},${y * 100 * tall}`).join(' ')} fill="currentColor" fillOpacity={[0.3, 0.6, 0.45][i % 3]} stroke="currentColor" strokeWidth="4" strokeLinejoin="round" />)}
      </svg>
    )
  const Icon = { swipe: GalleryHorizontalEnd, pile: Images, tape: StickyNote, film: Film, ticket: Ticket }[look] ?? LayoutGrid
  return <Icon size={size * 0.8} aria-hidden />
}
