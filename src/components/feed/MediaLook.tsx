// The photos and videos of a post in the look its author chose (LOOKS in lib/extras.ts). Used in the feed and, with the
// files still on the phone, as the preview while writing the post. A tap opens them over the whole screen.
import { Film, GalleryHorizontalEnd, Images, LayoutGrid, MapPin, Play, StickyNote, Ticket } from 'lucide-react'
import type { CSSProperties, ReactNode } from 'react'
import { LAYOUTS, MAX_IN_LAYOUT, boxOf, clipOf, shapes, type LayoutId } from '../../lib/shapes'
import { num, t } from '../../lib/i18n'
import './looks.css'

export type Shown = { key: string; kind: 'photo' | 'video'; url?: string; place?: string; hd?: boolean }
const TALL = 1.25 // height of the sheet divided by its width
const isLayout = (look: string): look is LayoutId => LAYOUTS.some((l) => l.id === look)

/** `quiet`: the preview of a post whose videos go up without their sound */
export function MediaLook({ media, look = '', filter, quiet, onOpen }: { media: Shown[]; look?: string; filter?: string; quiet?: boolean; onOpen?: (i: number) => void }) {
  if (media.length === 1) return <One m={media[0]} look={look} filter={filter} quiet={quiet} onOpen={onOpen} />
  const most = look === 'pile' ? 4 : isLayout(look) ? MAX_IN_LAYOUT : look ? media.length : 5
  const more = media.length - most
  const tile = (m: Shown, i: number, className = '', style?: CSSProperties, place = true) => (
    <button key={m.key} type="button" onClick={() => onOpen?.(i)} aria-label={`${m.kind === 'video' ? t('Open the video') : t('Open the photo')} ${num(i + 1)}${m.place ? `, ${m.place}` : ''}`} className={`look-tile ${className}`} style={style}>
      <Picture m={m} filter={filter} />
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
            {tile(m, i, '', undefined, false)}
            {m.place && <figcaption><MapPin size={12} aria-hidden /> {m.place}</figcaption>}
          </figure>
        ))}
      </div>
    )
  if (look === 'film' || look === 'swipe')
    return <div className={look === 'film' ? 'look-film' : 'look-swipe'} tabIndex={0} role="group" aria-label={t('Photos and video')}>{media.map((m, i) => tile(m, i))}</div>
  return <div className="look-mosaic" data-n={Math.min(media.length, most)}>{media.slice(0, most).map((m, i) => tile(m, i))}</div>
}

/** a single photo or video, with or without a frame */
function One({ m, look, filter, quiet, onOpen }: { m: Shown; look: string; filter?: string; quiet?: boolean; onOpen?: (i: number) => void }) {
  const wave = look === 'ribbon' ? { clipPath: clipOf(shapes('ribbon', 2, 1)[0].map(([x, y]) => [x, y * 1.72]), { x: 0, y: 0, w: 1, h: 1 }) } : undefined
  return (
    <figure className={`look-one ${['tape', 'film', 'ticket'].includes(look) ? `look-${look}-one` : ''}`}>
      {!m.url ? (
        <div className="skeleton aspect-[4/3] w-full" aria-hidden />
      ) : m.kind === 'video' ? (
        <>
          {/* #t: an iPhone shows no picture before you press play unless a moment is named */}
          <video src={`${m.url}#t=0.001`} controls muted={quiet} playsInline preload="metadata" aria-label={t('Video in the post')} style={{ filter }} />
          {m.hd && (
            <button type="button" aria-label={t('Watch in full quality')} onClick={(e) => (e.currentTarget.parentElement?.querySelector('video')?.pause(), onOpen?.(0))} className="look-hd">HD</button>
          )}
        </>
      ) : (
        <button type="button" aria-label={t('Open the photo')} onClick={() => onOpen?.(0)} style={wave}>
          <img src={m.url} alt={t('Photo in the post')} loading="lazy" style={{ filter }} />
        </button>
      )}
      {m.place && (look === 'tape' || look === 'ticket' ? <figcaption><MapPin size={13} aria-hidden /> {m.place}</figcaption> : m.kind === 'photo' && <Place name={m.place} />)}
    </figure>
  )
}

function Picture({ m, filter }: { m: Shown; filter?: string }) {
  if (!m.url) return <span className="skeleton block size-full" aria-hidden />
  if (m.kind === 'photo') return <img src={m.url} alt="" loading="lazy" style={{ filter }} />
  return (
    <>
      <video src={`${m.url}#t=0.001`} muted playsInline preload="metadata" tabIndex={-1} aria-hidden style={{ filter }} />
      <span className="look-play"><Play size={20} fill="currentColor" aria-hidden /></span>
    </>
  )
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
