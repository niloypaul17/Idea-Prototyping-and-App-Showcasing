// "What's on your mind?": write a post, add photos and videos, choose who sees it. Post closes the sheet at once; the
// card of PostingBar.tsx shows the upload, the AI check and the result.
import { pickTypes } from '../../lib/media'
import { useEffect, useMemo, useRef, useState } from 'react'
import { ImagePlus, MapPin, Volume2, VolumeX } from 'lucide-react'
import { MAX_FILES, MAX_LETTERS, extrasReady, fileProblem } from '../../lib/feed'
import { postLater } from '../../lib/posting'
import { FILTERS, filterCss, looksFor, type Dress, type PostEvent } from '../../lib/extras'
import { Attach, PlacePanel, type Attached } from './Attach'
import { LookIcon, MediaLook, type Shown } from './MediaLook'
import { MediaEditor } from './MediaEditor'
import { MediaTile } from './MediaTile'
import { Paper, PaperPick } from './Paper'
import { onPaper } from '../../lib/papers'
import { AudiencePick, useAudience } from './AudiencePick'
import { Button } from '../ui'
import { Sheet } from '../Sheet'
import { num, t } from '../../lib/i18n'

export function Composer({ me, start = '', photos = [], game, event, onClose, onPosted }: { me: string; start?: string; photos?: File[]; game?: boolean; event?: PostEvent; onClose: () => void; onPosted?: () => void }) {
  const [text, setText] = useState(start)
  const [files, setFiles] = useState<File[]>(photos)
  const seen = useAudience()
  const [error, setError] = useState('')
  const [attached, setAttached] = useState<Attached>({ extras: event ? { event } : {}, tagged: [] })
  const [ready, setReady] = useState(false)
  const [places, setPlaces] = useState<Map<File, string>>(new Map()) // a place of its own for a photo
  const [placing, setPlacing] = useState<File | null>(null)
  const [dress, setDress] = useState<Map<File, Dress>>(new Map()) // stickers, words, a drawing or a filter on one photo
  const [editing, setEditing] = useState<File | null>(null)
  const films = files.filter((f) => f.type.startsWith('video/')).length
  const looks = looksFor(files.length)
  const look = looks.some((l) => l.id === attached.extras.look) ? attached.extras.look : ''
  useEffect(() => void extrasReady().then(setReady), [])
  const pick = useRef<HTMLInputElement>(null)
  const photo = useRef<HTMLInputElement>(null) // one photo, to stand behind the words
  const [paper, setPaper] = useState('')
  const kinds = files.map((f) => ({ kind: f.type.startsWith('video/') ? 'video' : 'photo' }))
  const behind = paper === 'photo' && files.length === 1 // the photo is the background, not a photo of its own
  const bare = files.length === 0 || behind
  const written = onPaper(paper, text || '.', kinds) // '.': nothing written yet
  const field = useRef<HTMLTextAreaElement>(null)
  const was = useRef(written)
  useEffect(() => {
    // the field is another one on a background: go on writing where one was
    if (was.current === written) return
    was.current = written
    field.current?.focus()
    field.current?.setSelectionRange(text.length, text.length)
  }, [written, text])
  const previews = useMemo(() => files.map((f) => ({ f, url: URL.createObjectURL(f) })), [files])
  const shown = previews.map((p): Shown => ({ key: p.url, url: p.url, kind: p.f.type.startsWith('video/') ? 'video' : 'photo', place: places.get(p.f), dress: dress.get(p.f) }))
  const inHand = shown[files.indexOf(editing as File)]
  useEffect(() => () => previews.forEach((p) => URL.revokeObjectURL(p.url)), [previews])

  function add(list: FileList | null) {
    setError('')
    const next = [...files]
    for (const f of Array.from(list ?? [])) {
      if (next.length >= MAX_FILES) {
        setError(t('Up to {MAX_FILES} files per post.', { MAX_FILES }))
        break
      }
      const bad = fileProblem(f)
      if (bad) {
        setError(t(bad))
        continue
      }
      next.push(f)
    }
    setFiles(next)
    if (pick.current) pick.current.value = ''
  }

  function choosePaper(id: string) {
    if (behind) setFiles([])
    setPaper(id)
  }
  function putBehind(f?: File) {
    if (photo.current) photo.current.value = ''
    if (!f) return
    const bad = f.type.startsWith('image/') ? fileProblem(f) : 'Use a photo.'
    setError(bad ? t(bad) : '')
    if (!bad) (setFiles([f]), setPaper('photo'))
  }

  /** hands the post over and closes: it is sent in the background (lib/posting.ts) */
  function post() {
    if (!text.trim() && files.length === 0) return
    const extras = { ...attached.extras, paper: onPaper(paper, text, kinds) ? paper : undefined, mute: films ? attached.extras.mute : undefined, look: look || undefined, places: files.some((f) => places.get(f)) ? files.map((f) => places.get(f) ?? '') : undefined, dress: files.some((f) => dress.get(f)) ? files.map((f) => dress.get(f) ?? {}) : undefined }
    postLater({ circle: seen.circleId, body: text, audience: seen.value.audience, files, me, extras, tagged: attached.tagged })
    onPosted?.()
    onClose()
  }

  return (
    <>
    <Sheet title={t('Create a post')} onClose={onClose}>
      <div className="space-y-4">
        <label className="block">
          <span className="sr-only">{t('What is on your mind?')}</span>
          {written ? (
            <Paper id={paper} photo={behind ? previews[0]?.url : undefined} letters={text.length}>
              <span className="paper-copy" aria-hidden>{text || t('What\'s on your mind?')}{' '}</span>
              <textarea ref={field} autoFocus rows={1} value={text} maxLength={MAX_LETTERS} onChange={(e) => setText(e.target.value)} placeholder={t('What\'s on your mind?')} />
            </Paper>
          ) : <textarea
            ref={field}
            autoFocus
            value={text}
            maxLength={MAX_LETTERS}
            onChange={(e) => setText(e.target.value)}
            rows={4}
            placeholder={game ? t('Share a score, a clip or find teammates') : t('What\'s on your mind?')}
            className="w-full resize-none rounded-2xl border border-ink-300 bg-surface p-4 text-base leading-6 text-ink-950 placeholder:text-ink-500"
          />}
        </label>

        {ready && bare && (
          <div>
            <PaperPick value={paper} onPick={choosePaper} onNone={() => choosePaper('')} onPhoto={() => photo.current?.click()} />
            {paper && !written && <p className="mt-1 text-xs leading-5 text-ink-700">{t('A background is for short words: up to 280 letters and 10 lines.')}</p>}
          </div>
        )}

        {previews.length > 0 && !(behind && written) && (
          <ul className="grid grid-cols-2 gap-2 min-[360px]:grid-cols-3">
            {previews.map((p, i) => (
              <MediaTile key={p.url} media={shown[i]} n={i + 1} filter={filterCss(attached.extras.filter)} marked={placing === p.f} onEdit={ready ? () => setEditing(p.f) : undefined} onRemove={() => setFiles(files.filter((_, j) => j !== i))}>
                {ready && files.length > 1 && (
                  <button type="button" aria-label={places.get(p.f) ? t('Place of photo {n}: {place}. Change it', { n: num(i + 1), place: places.get(p.f)! }) : t('Add a place to photo {n}', { n: num(i + 1) })} aria-expanded={placing === p.f} onClick={() => setPlacing(placing === p.f ? null : p.f)} className="absolute bottom-0 left-0 grid size-11 items-end justify-start p-1">
                    <span className={`grid size-6 place-items-center rounded-full ${places.get(p.f) ? 'bg-accent text-on-accent' : 'bg-ink-950/70 text-paper'}`}><MapPin size={14} aria-hidden /></span>
                  </button>
                )}
              </MediaTile>
            ))}
          </ul>
        )}
        {placing && files.includes(placing) && (
          <div className="glass-lite space-y-2 rounded-2xl p-2">
            <p className="flex items-center justify-between gap-2 text-sm font-medium text-ink-900">
              {t('Where is photo {n}?', { n: num(files.indexOf(placing) + 1) })}
              {places.get(placing) && <button type="button" className="min-h-11 text-sm underline" onClick={() => (setPlaces(new Map([...places].filter(([f]) => f !== placing))), setPlacing(null))}>{t('Remove {place}', { place: places.get(placing)! })}</button>}
            </p>
            <PlacePanel key={files.indexOf(placing)} onPick={(name) => (setPlaces(new Map(places).set(placing, name.slice(0, 80))), setPlacing(null))} />
          </div>
        )}
        <div className="flex items-center justify-between gap-2">
          <input ref={pick} type="file" accept={pickTypes()} multiple hidden onChange={(e) => add(e.target.files)} />
          <Button kind="secondary" className="h-11! px-4! text-sm!" onClick={() => pick.current?.click()} disabled={files.length >= MAX_FILES}>
            <ImagePlus size={18} aria-hidden /> {t('Photo or video')}
          </Button>
          <span className="text-xs text-ink-700">{num(text.length)}/{num(MAX_LETTERS)}</span>
        </div>
        {ready && files.length > 0 && !(behind && written) && <p className="text-xs leading-5 text-ink-700">{t('Tap a photo or video to add stickers, words, a drawing or a filter.')}</p>}
        <p className="text-xs leading-5 text-ink-700">{t('Up to 30 photos and videos, of any length. They keep their full quality. Add #hashtags in your words.')}</p>

        {ready && files.length > 0 && !(behind && written) && (
          <div className="space-y-2">
            <div className="flex gap-2 overflow-x-auto pb-1" role="radiogroup" aria-label={t('Look of the post')}>
              {looks.map((l) => (
                <button key={l.id} type="button" role="radio" aria-checked={look === l.id} onClick={() => setAttached({ ...attached, extras: { ...attached.extras, look: l.id || undefined } })} className={`flex h-[62px] min-w-[66px] shrink-0 flex-col items-center justify-center gap-1 rounded-xl px-2 text-xs ${look === l.id ? 'bg-accent-tint font-medium text-accent-strong ring-1 ring-accent-strong' : 'glass-lite text-ink-900'}`}>
                  <LookIcon look={l.id} count={files.length} /> {files.length === 1 && !l.id ? t('Plain') : t(l.label)}
                </button>
              ))}
            </div>
            <div className="mx-auto max-w-[300px]" aria-label={t('How it will look')} role="group">
              <MediaLook media={shown} look={look} filter={filterCss(attached.extras.filter)} quiet={attached.extras.mute} />
            </div>
          </div>
        )}
        {films > 0 && (
          <button type="button" role="switch" aria-checked={!attached.extras.mute} onClick={() => setAttached({ ...attached, extras: { ...attached.extras, mute: attached.extras.mute ? undefined : true } })} className="glass-lite flex min-h-12 w-full items-center gap-2 rounded-xl px-4 py-2 text-left">
            {attached.extras.mute ? <VolumeX size={18} aria-hidden className="shrink-0" /> : <Volume2 size={18} aria-hidden className="shrink-0" />}
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium text-ink-950">{t('Sound of the video')}</span>
              <span className="block text-xs leading-5 text-ink-700">{attached.extras.mute ? t('The sound is taken out before the video is sent. Nobody can hear it.') : t('People hear what your camera recorded.')}</span>
            </span>
            <span className="shrink-0 text-sm font-medium text-accent-strong">{attached.extras.mute ? t('Off') : t('On')}</span>
          </button>
        )}
        {ready && files.length > 0 && !(behind && written) && (
          <div className="flex gap-2 overflow-x-auto" role="radiogroup" aria-label={t('Filter')}>
            {FILTERS.map((f) => (
              <button key={f.id} type="button" role="radio" aria-checked={(attached.extras.filter ?? '') === f.id} onClick={() => setAttached({ ...attached, extras: { ...attached.extras, filter: f.id || undefined } })} className={`h-11 shrink-0 rounded-xl px-4 text-sm ${(attached.extras.filter ?? '') === f.id ? 'bg-accent-tint font-medium text-accent-strong' : 'glass-lite text-ink-700'}`}>{t(f.label)}</button>
            ))}
          </div>
        )}
        {ready && <Attach value={attached} onChange={setAttached} />}

        <input ref={photo} type="file" accept="image/heic,image/heif,image/*" hidden onChange={(e) => putBehind(e.target.files?.[0])} />
        <AudiencePick value={seen.value} onChange={seen.change} />

        {files.length > 0 && <p className="text-xs leading-5 text-ink-700">{t('Haatmilao AI looks at photos and videos first. Only nudity is blurred until somebody taps.')}</p>}
        {error && <p role="alert" className="text-sm text-urgent">{error}</p>}
        <Button className="w-full" disabled={!text.trim() && files.length === 0} onClick={post}>
          {t('Post')}
        </Button>
      </div>
    </Sheet>
    {editing && inHand && <MediaEditor key={inHand.key} media={inHand} filter={attached.extras.filter} onDone={(d) => setDress(new Map(dress).set(editing, d))} onClose={() => setEditing(null)} />}
    </>
  )
}
