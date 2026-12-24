// A post's photos and video over the whole screen, in full quality: the original when this browser can open it
// (HDR on screens that have it), otherwise the copy from the feed.
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import { signedUrls, type FeedMedia } from '../../lib/feed'
import { best } from '../../lib/media'
import { t } from '../../lib/i18n'

export function FullMedia({ media, start, filter, onClose }: { media: FeedMedia[]; start: number; filter?: string; onClose: () => void }) {
  const [at, setAt] = useState(start)
  const [links, setLinks] = useState<Record<string, string>>({})
  const [failed, setFailed] = useState<Set<string>>(new Set()) // originals this browser could not open after all
  const box = useRef<HTMLDialogElement>(null)
  const m = media[at]
  const original = best(m)
  const path = failed.has(original) || (links[m.path] && !links[original]) ? m.path : original // tidied away: the copy
  const url = links[path]
  const back = () => path !== m.path && setFailed((f) => new Set(f).add(path))
  const go = (by: number) => setAt((n) => Math.min(media.length - 1, Math.max(0, n + by)))

  useEffect(() => box.current?.showModal(), [])
  useEffect(() => void signedUrls([m.path, best(m)]).then((l) => setLinks((old) => ({ ...old, ...l }))), [m])

  return createPortal(
    <dialog
      ref={box}
      aria-label={t('Photos and video')}
      onClose={onClose}
      onKeyDown={(e) => (e.key === 'ArrowRight' ? go(1) : e.key === 'ArrowLeft' && go(-1))}
      className="full-media"
    >
      {!url ? (
        <span className="text-sm text-white/80" role="status">{t('Loading…')}</span>
      ) : m.kind === 'video' ? (
        <video
          key={path}
          src={url}
          controls
          autoPlay
          playsInline
          style={{ filter }}
          aria-label={t('Video in the post')}
          onError={back}
          onLoadedMetadata={(e) => e.currentTarget.videoWidth === 0 && back()} // sound only: the picture's format is unknown here
        />
      ) : (
        <img key={path} src={url} alt={t('Photo in the post')} style={{ filter }} onError={back} />
      )}
      <button type="button" aria-label={t('Close')} onClick={() => box.current?.close()} className="full-close"><X size={22} aria-hidden /></button>
      {media.length > 1 && (
        <p className="full-steps">
          <button type="button" aria-label={t('Previous')} disabled={at === 0} onClick={() => go(-1)}><ChevronLeft size={24} aria-hidden /></button>
          <span className="tabular-nums">{at + 1}/{media.length}</span>
          <button type="button" aria-label={t('Next')} disabled={at === media.length - 1} onClick={() => go(1)}><ChevronRight size={24} aria-hidden /></button>
        </p>
      )}
    </dialog>,
    document.body,
  )
}
