// "What's on your mind?": write a post, add photos and videos, choose who sees it. Post closes the sheet at once; the
// card of PostingBar.tsx shows the upload, the AI check and the result.
import { pickTypes } from '../../lib/media'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Clapperboard, ImagePlus, MapPin, Volume2, VolumeX, X } from 'lucide-react'
import { AUDIENCES, MAX_FILES, checkOptional, extrasReady, fileProblem, type Audience } from '../../lib/feed'
import { postLater } from '../../lib/posting'
import { FILTERS, filterCss, looksFor } from '../../lib/extras'
import { Attach, PlacePanel, type Attached } from './Attach'
import { LookIcon, MediaLook } from './MediaLook'
import { Button } from '../ui'
import { Sheet } from '../Sheet'
import { num, t } from '../../lib/i18n'

export function Composer({ circle, circleName, me, start = '', photos = [], game, onClose, onPosted }: { circle: string; circleName: string; me: string; start?: string; photos?: File[]; game?: boolean; onClose: () => void; onPosted?: () => void }) {
  const [text, setText] = useState(start)
  const [check, setCheck] = useState(true)
  const [canSkip, setCanSkip] = useState(false)
  useEffect(() => void checkOptional().then(setCanSkip), [])
  const [files, setFiles] = useState<File[]>(photos)
  const [audience, setAudience] = useState<Audience>('community')
  const [error, setError] = useState('')
  const [attached, setAttached] = useState<Attached>({ extras: {}, tagged: [] })
  const [ready, setReady] = useState(false)
  const [places, setPlaces] = useState<Map<File, string>>(new Map()) // a place of its own for a photo
  const [placing, setPlacing] = useState<File | null>(null)
  const films = files.filter((f) => f.type.startsWith('video/')).length
  const looks = looksFor(files.length)
  const look = looks.some((l) => l.id === attached.extras.look) ? attached.extras.look : ''
  useEffect(() => void extrasReady().then(setReady), [])
  const pick = useRef<HTMLInputElement>(null)
  const previews = useMemo(() => files.map((f) => ({ f, url: URL.createObjectURL(f) })), [files])
  useEffect(() => () => previews.forEach((p) => URL.revokeObjectURL(p.url)), [previews])

  async function add(list: FileList | null) {
    setError('')
    let videos = files.filter((f) => f.type.startsWith('video/')).length
    const next = [...files]
    for (const f of Array.from(list ?? [])) {
      if (next.length >= MAX_FILES) {
        setError(t('Up to {MAX_FILES} files per post.', { MAX_FILES }))
        break
      }
      const bad = await fileProblem(f, videos)
      if (bad) {
        setError(t(bad))
        continue
      }
      if (f.type.startsWith('video/')) videos++
      next.push(f)
    }
    setFiles(next)
    if (pick.current) pick.current.value = ''
  }

  /** hands the post over and closes: it is sent in the background (lib/posting.ts) */
  function post() {
    if (!text.trim() && files.length === 0) return
    const extras = { ...attached.extras, mute: films ? attached.extras.mute : undefined, look: look || undefined, places: files.some((f) => places.get(f)) ? files.map((f) => places.get(f) ?? '') : undefined }
    postLater({ circle, body: text, audience, files, me, extras, tagged: attached.tagged, check })
    onPosted?.()
    onClose()
  }

  return (
    <Sheet title={t('Create a post')} subtitle={t('In {circleName}', { circleName })} onClose={onClose}>
      <div className="space-y-3">
        <label className="block">
          <span className="sr-only">{t('What is on your mind?')}</span>
          <textarea
            autoFocus
            value={text}
            maxLength={2000}
            onChange={(e) => setText(e.target.value)}
            rows={4}
            placeholder={game ? t('Share a score, a clip or find teammates') : t('What\'s on your mind?')}
            className="w-full resize-none rounded-[14px] border border-ink-300 bg-surface p-3 text-[16px] leading-6 text-ink-950 placeholder:text-ink-500"
          />
        </label>

        {previews.length > 0 && (
          <ul className="grid grid-cols-4 gap-2">
            {previews.map((p, i) => (
              <li key={p.url} className={`relative aspect-square overflow-hidden rounded-[10px] bg-ink-100 ${placing === p.f ? 'ring-2 ring-accent-strong' : ''}`}>
                {p.f.type.startsWith('video/') ? (
                  <span className="grid size-full place-items-center text-ink-700"><Clapperboard size={26} aria-label={t('Video')} /></span>
                ) : (
                  <img src={p.url} alt="" className="size-full object-cover" style={{ filter: filterCss(attached.extras.filter) }} />
                )}
                <button type="button" aria-label={t('Remove this file')} onClick={() => setFiles(files.filter((_, j) => j !== i))} className="absolute top-0 right-0 grid size-11 place-items-start justify-end p-1 text-paper">
                  <span className="grid size-6 place-items-center rounded-full bg-ink-950/70"><X size={14} aria-hidden /></span>
                </button>
                {ready && files.length > 1 && (
                  <button type="button" aria-label={places.get(p.f) ? t('Place of photo {n}: {place}. Change it', { n: num(i + 1), place: places.get(p.f)! }) : t('Add a place to photo {n}', { n: num(i + 1) })} aria-expanded={placing === p.f} onClick={() => setPlacing(placing === p.f ? null : p.f)} className="absolute bottom-0 left-0 grid size-11 items-end justify-start p-1">
                    <span className={`grid size-6 place-items-center rounded-full ${places.get(p.f) ? 'bg-accent text-on-accent' : 'bg-ink-950/70 text-paper'}`}><MapPin size={14} aria-hidden /></span>
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
        {placing && files.includes(placing) && (
          <div className="glass-lite space-y-1.5 rounded-[14px] p-2.5">
            <p className="flex items-center justify-between gap-2 text-sm font-medium text-ink-900">
              {t('Where is photo {n}?', { n: num(files.indexOf(placing) + 1) })}
              {places.get(placing) && <button type="button" className="min-h-11 text-sm underline" onClick={() => (setPlaces(new Map([...places].filter(([f]) => f !== placing))), setPlacing(null))}>{t('Remove {place}', { place: places.get(placing)! })}</button>}
            </p>
            <PlacePanel key={files.indexOf(placing)} onPick={(name) => (setPlaces(new Map(places).set(placing, name.slice(0, 80))), setPlacing(null))} />
          </div>
        )}
        <div className="flex items-center justify-between gap-2">
          <input ref={pick} type="file" accept={pickTypes()} multiple hidden onChange={(e) => void add(e.target.files)} />
          <Button kind="secondary" className="h-11! px-3! text-sm!" onClick={() => pick.current?.click()} disabled={files.length >= MAX_FILES}>
            <ImagePlus size={18} aria-hidden /> {t('Photo or video')}
          </Button>
          <span className="text-xs text-ink-700">{text.length}/2000</span>
        </div>
        <p className="text-xs leading-5 text-ink-700">{t('Up to 10 photos and videos, 3 of them videos of up to 30 seconds. They keep their full quality. Add #hashtags in your words.')}</p>

        {ready && files.length > 0 && (
          <div className="space-y-2">
            <div className="flex gap-1.5 overflow-x-auto pb-1" role="radiogroup" aria-label={t('Look of the post')}>
              {looks.map((l) => (
                <button key={l.id} type="button" role="radio" aria-checked={look === l.id} onClick={() => setAttached({ ...attached, extras: { ...attached.extras, look: l.id || undefined } })} className={`flex h-[62px] min-w-[66px] shrink-0 flex-col items-center justify-center gap-1 rounded-[12px] px-2 text-xs ${look === l.id ? 'bg-accent-tint font-medium text-accent-strong ring-1 ring-accent-strong' : 'glass-lite text-ink-900'}`}>
                  <LookIcon look={l.id} count={files.length} /> {files.length === 1 && !l.id ? t('Plain') : t(l.label)}
                </button>
              ))}
            </div>
            <div className="mx-auto max-w-[300px]" aria-label={t('How it will look')} role="group">
              <MediaLook media={previews.map((p) => ({ key: p.url, url: p.url, kind: p.f.type.startsWith('video/') ? 'video' : 'photo', place: places.get(p.f) }))} look={look} filter={filterCss(attached.extras.filter)} quiet={attached.extras.mute} />
            </div>
          </div>
        )}
        {films > 0 && (
          <button type="button" role="switch" aria-checked={!attached.extras.mute} onClick={() => setAttached({ ...attached, extras: { ...attached.extras, mute: attached.extras.mute ? undefined : true } })} className="glass-lite flex min-h-12 w-full items-center gap-3 rounded-[12px] px-3 py-2 text-left">
            {attached.extras.mute ? <VolumeX size={18} aria-hidden className="shrink-0" /> : <Volume2 size={18} aria-hidden className="shrink-0" />}
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-medium text-ink-950">{t('Sound of the video')}</span>
              <span className="block text-xs leading-5 text-ink-700">{attached.extras.mute ? t('The sound is taken out before the video is sent. Nobody can hear it.') : t('People hear what your camera recorded.')}</span>
            </span>
            <span className="shrink-0 text-sm font-medium text-accent-strong">{attached.extras.mute ? t('Off') : t('On')}</span>
          </button>
        )}
        {ready && files.length > 0 && (
          <div className="flex gap-1.5 overflow-x-auto" role="radiogroup" aria-label={t('Filter')}>
            {FILTERS.map((f) => (
              <button key={f.id} type="button" role="radio" aria-checked={(attached.extras.filter ?? '') === f.id} onClick={() => setAttached({ ...attached, extras: { ...attached.extras, filter: f.id || undefined } })} className={`h-11 shrink-0 rounded-[10px] px-3 text-sm ${(attached.extras.filter ?? '') === f.id ? 'bg-accent-tint font-medium text-accent-strong' : 'glass-lite text-ink-700'}`}>{t(f.label)}</button>
            ))}
          </div>
        )}
        {ready && <Attach value={attached} onChange={setAttached} />}

        <fieldset>
          <legend className="mb-1.5 text-sm font-medium text-ink-700">{t('Who can see this?')}</legend>
          <div className="space-y-1.5">
            {AUDIENCES.map((a) => (
              <button key={a.id} type="button" aria-pressed={audience === a.id} onClick={() => setAudience(a.id)} className={`flex min-h-12 w-full items-center gap-3 rounded-[12px] px-3 py-2 text-left ${audience === a.id ? 'bg-accent-tint text-accent-strong ring-1 ring-accent-strong/50' : 'glass-lite text-ink-900'}`}>
                <a.icon size={18} aria-hidden className="shrink-0" />
                <span className="min-w-0">
                  <span className="block text-[15px] font-medium">{t(a.label)}</span>
                  <span className="block text-xs text-ink-700">{t(a.note)}</span>
                </span>
              </button>
            ))}
          </div>
        </fieldset>

        {canSkip && files.length === 0 ? (
          <label className="glass-lite flex min-h-12 items-center gap-3 rounded-[12px] px-3 py-2">
            <input type="checkbox" checked={check} onChange={(e) => setCheck(e.target.checked)} className="size-5 shrink-0 accent-[var(--color-accent-strong)]" />
            <span className="min-w-0">
              <span className="block text-[15px] font-medium text-ink-950">{t('Check with Haatmilao AI')}</span>
              <span className="block text-xs leading-5 text-ink-700">{check ? t('Your post gets a tick that shows it was checked.') : t('Goes up at once, without a tick. People can still report it.')}</span>
            </span>
          </label>
        ) : (
          files.length > 0 && <p className="text-xs leading-5 text-ink-700">{t('Photos and videos are always checked by Haatmilao AI.')}</p>
        )}
        <p className="rounded-[12px] bg-ink-100/60 px-3 py-2 text-xs leading-5 text-ink-700">
          {t('The rules hold for every post: no politics, abuse, nudity, violence, scams or other people\'s private details.')}
        </p>
        {error && <p role="alert" className="text-sm text-urgent">{error}</p>}
        <Button className="w-full" disabled={!text.trim() && files.length === 0} onClick={post}>
          {t('Post')}
        </Button>
      </div>
    </Sheet>
  )
}
