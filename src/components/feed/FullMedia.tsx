// A post's photos and videos over the whole screen, side by side: swipe to the next one (the browser's own scrolling, so
// it follows the finger). Each shows in full quality: the original when this browser can open it (HDR on screens that
// have it), otherwise the copy from the feed. The bar (PostTools) goes away while a video plays; a tap brings it back.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ChevronLeft, ChevronRight, MapPin, X } from 'lucide-react'
import { playList, type FeedMedia, type FeedRow } from '../../lib/feed'
import { filterCss, type Dress } from '../../lib/extras'
import { signedUrls } from '../../lib/mediaLinks'
import { best } from '../../lib/media'
import { stopSong } from '../../lib/song'
import { useSwipeDown } from '../../hooks/useSwipeDown'
import { t } from '../../lib/i18n'
import { CannotPlay } from './CannotPlay'
import { DressArt } from './DressArt'
import { PartsPlayer } from './PartsPlayer'
import { PostTools } from './PostTools'

export function FullMedia({ media, start, filter, dress, places, row, me, onClose }: { media: FeedMedia[]; start: number; row?: FeedRow; me?: string; filter?: string; dress?: Dress[]; places?: string[]; onClose: () => void }) {
  const [at, setAt] = useState(start)
  const box = useRef<HTMLDialogElement>(null)
  const strip = useRef<HTMLDivElement>(null)
  const room = useRef<HTMLDivElement>(null)
  const [speed, setSpeed] = useState(1) // for this visit; the next one starts at 1 again
  const [playing, setPlaying] = useState(false)
  const [busy, setBusy] = useState(false) // a choice or a window of the bar is open
  const [awake, setAwake] = useState(true)
  const [bare, setBare] = useState(false) // a photo without anything over it
  const timer = useRef(0)
  const was = useRef(false) // hidden when the finger came down: by the time of the click the focus has woken the bar
  const film = media[at].kind === 'video'
  const hidden = !busy && (film ? playing && !awake : bare)
  const wake = useCallback(() => {
    setAwake(true)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setAwake(false), 3000)
  }, [])
  useEffect(() => {
    wake()
    return () => window.clearTimeout(timer.current)
  }, [wake, playing, at])
  /** true: this tap only brought the bar back */
  function tap() {
    if (!film) setBare(!bare)
    else if (was.current) wake()
    return film && was.current
  }
  /** the whole screen of the phone or computer, without the browser around it */
  function screen(v: HTMLVideoElement) {
    if (document.fullscreenElement) void document.exitFullscreen()
    else if (document.fullscreenEnabled) void room.current?.requestFullscreen().catch(() => undefined)
    else (v as HTMLVideoElement & { webkitEnterFullscreen?: () => void }).webkitEnterFullscreen?.() // iPhone
  }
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
      onClose={(e) => e.target === e.currentTarget && onClose()}
      onCancel={(e) => busy && e.preventDefault()} // Escape closes what is open in the bar first
      onKeyDown={(e) => {
        wake()
        if ((e.target as HTMLElement).closest('input, .app-sheet, [role=radiogroup]')) return // the arrows move the video there
        const by = { ArrowRight: 1, ArrowLeft: -1 }[e.key]
        if (by) (e.preventDefault(), go(by))
      }}
      className="full-media"
    >
      <div ref={room} className="full-room" data-sheets data-bare={hidden || undefined} onPointerMove={(e) => e.pointerType === 'mouse' && wake()} onFocus={wake} onPointerDownCapture={(e) => {
        was.current = hidden && e.pointerType !== 'mouse' // a mouse has shown the bar by coming here
        if ((e.target as Element).closest('button, input')) wake()
      }}>
      <div ref={strip} tabIndex={0} className="full-strip" onScroll={(e) => setAt(Math.min(media.length - 1, Math.max(0, Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))))}>
        {media.map((m, i) => <Slide key={m.path} m={m} near={Math.abs(i - at) <= 1} on={i === at} filter={filterCss(dress?.[i]?.filter) ?? filter} dress={dress?.[i]} speed={speed} idle={hidden} onPlaying={setPlaying} onTap={tap} onFull={screen} />)}
      </div>
      <button type="button" aria-label={t('Close')} onClick={() => box.current?.close()} className="full-close"><X size={22} aria-hidden /></button>
      {media.length > 1 && (
        <p className="full-steps">
          <button type="button" aria-label={t('Previous')} disabled={at === 0} onClick={() => go(-1)}><ChevronLeft size={24} aria-hidden /></button>
          <span className="tabular-nums" aria-live="polite">{at + 1}/{media.length}</span>
          <button type="button" aria-label={t('Next')} disabled={at === media.length - 1} onClick={() => go(1)}><ChevronRight size={24} aria-hidden /></button>
        </p>
      )}
      <div className={`full-foot ${film ? 'has-film' : ''}`}>
        {places?.[at] && <p className="full-place"><MapPin size={14} aria-hidden /> {places[at]}</p>}
        <PostTools row={row} me={me} speed={film ? speed : undefined} onSpeed={setSpeed} onBusy={setBusy} />
      </div>
      </div>
    </dialog>,
    document.body,
  )
}

type SlideProps = { m: FeedMedia; near: boolean; on: boolean; filter?: string; dress?: Dress; speed: number; idle: boolean; onPlaying: (on: boolean) => void; onTap: () => boolean; onFull: (v: HTMLVideoElement) => void }
function Slide({ m, near, on, filter, dress, speed, idle, onPlaying, onTap, onFull }: SlideProps) {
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
        <img src={url} alt={t('Photo in the post')} style={{ filter }} onClick={onTap} onLoad={(e) => setRatio(e.currentTarget.naturalWidth / e.currentTarget.naturalHeight)} onError={back} />
      ) : broken ? (
        <CannotPlay urls={files.map((x) => links[x.p])} />
      ) : (
        on && <PartsPlayer key={path} pieces={files.map((x) => ({ url: links[x.p], s: x.s }))} controls autoPlay speed={speed} idle={idle} label={t('Video in the post')} className="size-full object-contain" style={{ filter }} onFirst={(v) => setRatio(v.videoWidth / v.videoHeight)} onBroken={back} onPlaying={onPlaying} onTap={onTap} onFull={onFull} />
      )}
      {url && !broken && <DressArt dress={dress} ratio={ratio} />}
    </div>
  )
}
