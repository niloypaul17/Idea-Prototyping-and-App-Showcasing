// A post's photos and videos over the whole screen, side by side: swipe to the next one (the browser's own scrolling, so
// it follows the finger). Each shows in full quality: the original when this browser can open it (HDR on screens that
// have it), otherwise the copy from the feed.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ChevronLeft, ChevronRight, MapPin, X } from 'lucide-react'
import { playList, type FeedMedia } from '../../lib/feed'
import { filterCss, type Dress } from '../../lib/extras'
import { signedUrls } from '../../lib/mediaLinks'
import { best } from '../../lib/media'
import { stopSong } from '../../lib/song'
import { useSwipeDown } from '../../hooks/useSwipeDown'
import { t } from '../../lib/i18n'
import { CannotPlay } from './CannotPlay'
import { DressArt } from './DressArt'
import { PartsPlayer } from './PartsPlayer'

export function FullMedia({ media, start, filter, dress, places, onClose }: { media: FeedMedia[]; start: number; filter?: string; dress?: Dress[]; places?: string[]; onClose: () => void }) {
  const [at, setAt] = useState(start)
  const box = useRef<HTMLDialogElement>(null)
  const strip = useRef<HTMLDivElement>(null)
  const go = (by: number) => strip.current?.scrollTo({ left: (at + by) * strip.current.clientWidth, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })

  useSwipeDown(box, () => box.current?.close())
  useLayoutEffect(() => {
    box.current?.showModal()
    strip.current?.scrollTo({ left: start * strip.current.clientWidth })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(() => {
    if (media[at].kind === 'video') stopSong() // the video has its own sound
    // turning the phone changes the width: stay on the same photo
    const stay = () => strip.current?.scrollTo({ left: at * strip.current.clientWidth })
    window.addEventListener('resize', stay)
    return () => window.removeEventListener('resize', stay)
  }, [at, media])

  return createPortal(
    <dialog
      ref={box}
      aria-label={t('Photos and video')}
      onClose={onClose}
      onKeyDown={(e) => {
        const by = { ArrowRight: 1, ArrowLeft: -1 }[e.key]
        if (by) (e.preventDefault(), go(by))
      }}
      className="full-media"
    >
      <div ref={strip} tabIndex={0} className="full-strip" onScroll={(e) => setAt(Math.min(media.length - 1, Math.max(0, Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))))}>
        {media.map((m, i) => <Slide key={m.path} m={m} near={Math.abs(i - at) <= 1} on={i === at} filter={filterCss(dress?.[i]?.filter) ?? filter} dress={dress?.[i]} />)}
      </div>
      <button type="button" aria-label={t('Close')} onClick={() => box.current?.close()} className="full-close"><X size={22} aria-hidden /></button>
      {media.length > 1 && (
        <p className="full-steps">
          <button type="button" aria-label={t('Previous')} disabled={at === 0} onClick={() => go(-1)}><ChevronLeft size={24} aria-hidden /></button>
          <span className="tabular-nums" aria-live="polite">{at + 1}/{media.length}</span>
          <button type="button" aria-label={t('Next')} disabled={at === media.length - 1} onClick={() => go(1)}><ChevronRight size={24} aria-hidden /></button>
        </p>
      )}
      {places?.[at] && <p className="full-place"><MapPin size={14} aria-hidden /> {places[at]}</p>}
    </dialog>,
    document.body,
  )
}

function Slide({ m, near, on, filter, dress }: { m: FeedMedia; near: boolean; on: boolean; filter?: string; dress?: Dress }) {
  const [ratio, setRatio] = useState(m.w && m.h ? m.w / m.h : undefined) // older posts do not know their size
  const [links, setLinks] = useState<Record<string, string>>({})
  const [failed, setFailed] = useState(false) // the original could not be opened here after all
  const original = best(m)
  const path = failed || (links[m.path] && !links[original]) ? m.path : original // tidied away: the copy
  const url = links[path]
  const [broken, setBroken] = useState(false) // nor the copy
  const back = () => (path !== m.path ? setFailed(true) : setBroken(true))
  const files = playList(m, path)
  useEffect(() => {
    // the neighbours load ahead, so a swipe never lands on a black screen
    if (near) void signedUrls([...playList(m), ...playList(m, best(m))].map((x) => x.p)).then(setLinks)
  }, [m, near])

  return (
    <div className="full-slide" inert={!on}>
      {!url ? (
        <span className="text-sm text-white/80" role="status">{t('Loading…')}</span>
      ) : m.kind === 'photo' ? (
        <img src={url} alt={t('Photo in the post')} style={{ filter }} onLoad={(e) => setRatio(e.currentTarget.naturalWidth / e.currentTarget.naturalHeight)} onError={back} />
      ) : broken ? (
        <CannotPlay urls={files.map((x) => links[x.p])} />
      ) : files.length > 1 ? (
        on && <PartsPlayer key={path} pieces={files.map((x) => ({ url: links[x.p], s: x.s }))} controls autoPlay label={t('Video in the post')} className="size-full object-contain" style={{ filter }} onBroken={back} />
      ) : (
        on && (
          <video
            key={path}
            src={url}
            controls
            autoPlay
            playsInline
            style={{ filter }}
            aria-label={t('Video in the post')}
            onError={back}
            onLoadedMetadata={(e) => (e.currentTarget.videoWidth === 0 ? back() : setRatio(e.currentTarget.videoWidth / e.currentTarget.videoHeight))} // sound only: the picture's format is unknown here
          />
        )
      )}
      {url && !broken && <DressArt dress={dress} ratio={ratio} />}
    </div>
  )
}
