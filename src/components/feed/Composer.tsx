// "What's on your mind?": write a post, add photos or one short video, choose who sees it. After posting, the
// sheet shows the AI check: live, not allowed (with the reason), or still checking.
import { pickTypes } from '../../lib/media'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Check, Clapperboard, ImagePlus, X } from 'lucide-react'
import { AUDIENCES, MAX_FILES, createPost, checkOptional, extrasReady, fileProblem, type Audience, type PostResult } from '../../lib/feed'
import { FILTERS, filterCss } from '../../lib/extras'
import { Attach, type Attached } from './Attach'
import { errorText } from '../../lib/supabase'
import { Button } from '../ui'
import { Sheet } from '../Sheet'
import { num, t } from '../../lib/i18n'

export function Composer({ circle, circleName, me, start = '', photos = [], game, onClose, onPosted }: { circle: string; circleName: string; me: string; start?: string; photos?: File[]; game?: boolean; onClose: () => void; onPosted: () => void }) {
  const [text, setText] = useState(start)
  const [check, setCheck] = useState(true)
  const [canSkip, setCanSkip] = useState(false)
  useEffect(() => void checkOptional().then(setCanSkip), [])
  const [files, setFiles] = useState<File[]>(photos)
  const [audience, setAudience] = useState<Audience>('community')
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [result, setResult] = useState<PostResult | null>(null)
  const [attached, setAttached] = useState<Attached>({ extras: {}, tagged: [] })
  const [ready, setReady] = useState(false)
  useEffect(() => void extrasReady().then(setReady), [])
  const pick = useRef<HTMLInputElement>(null)
  const previews = useMemo(() => files.map((f) => ({ f, url: URL.createObjectURL(f) })), [files])
  useEffect(() => () => previews.forEach((p) => URL.revokeObjectURL(p.url)), [previews])

  async function add(list: FileList | null) {
    setError('')
    let have = files.some((f) => f.type.startsWith('video/'))
    const next = [...files]
    for (const f of Array.from(list ?? [])) {
      if (next.length >= MAX_FILES) {
        setError(t('Up to {MAX_FILES} files per post.', { MAX_FILES }))
        break
      }
      const bad = await fileProblem(f, have)
      if (bad) {
        setError(t(bad))
        continue
      }
      if (f.type.startsWith('video/')) have = true
      next.push(f)
    }
    setFiles(next)
    if (pick.current) pick.current.value = ''
  }

  async function post() {
    if (busy || (!text.trim() && files.length === 0)) return
    setError('')
    setBusy(files.length ? t('Uploading…') : t('Posting…'))
    try {
      const r = await createPost({ circle, body: text, audience, files, me, extras: attached.extras, tagged: attached.tagged, check, onVideo: (share) => setBusy(share < 1 ? t('Getting the video ready… {n}%', { n: num(Math.round(share * 100)) }) : t('Uploading…')), onCheck: () => setBusy(t('AI is checking, about a minute…')) })
      setResult(r)
      onPosted()
    } catch (e) {
      setError(errorText(e))
    }
    setBusy('')
  }

  if (result)
    return (
      <Sheet title={result.status === 'published' ? t('Your post is live') : result.status === 'rejected' ? t('This post is not allowed') : t('Your post is being checked')} onClose={onClose}>
        <div role="status" className="space-y-4">
          <p className="text-base leading-6 text-ink-900">
            {result.status === 'published' && t('{v1} People who can see it will find it in the feed.', { v1: result.checked === false ? t('Posted without the AI check.') : t('Haatmilao AI checked it.') })}
            {result.status === 'rejected' && t('{reason} You can see it in your feed, but nobody else can.', { reason: result.reason })}
            {result.status === 'pending' && t('The checker is busy. Only you can see the post until it passes. Open Home again in a minute and tap the refresh icon on your post.')}
          </p>
          <Button className="w-full" onClick={onClose}>
            <Check size={18} aria-hidden /> {t('Done')}
          </Button>
        </div>
      </Sheet>
    )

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
              <li key={p.url} className="relative aspect-square overflow-hidden rounded-[10px] bg-ink-100">
                {p.f.type.startsWith('video/') ? (
                  <span className="grid size-full place-items-center text-ink-700"><Clapperboard size={26} aria-label={t('Video')} /></span>
                ) : (
                  <img src={p.url} alt="" className="size-full object-cover" style={{ filter: filterCss(attached.extras.filter) }} />
                )}
                <button type="button" aria-label={t('Remove this file')} onClick={() => setFiles(files.filter((_, j) => j !== i))} className="absolute right-1 top-1 grid size-11 place-items-center rounded-full bg-ink-950/70 text-paper">
                  <X size={14} aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="flex items-center justify-between gap-2">
          <input ref={pick} type="file" accept={pickTypes()} multiple hidden onChange={(e) => void add(e.target.files)} />
          <Button kind="secondary" className="h-11! px-3! text-sm!" onClick={() => pick.current?.click()} disabled={files.length >= MAX_FILES}>
            <ImagePlus size={18} aria-hidden /> {t('Photo or video')}
          </Button>
          <span className="text-xs text-ink-700">{text.length}/2000</span>
        </div>
        <p className="text-xs leading-5 text-ink-700">{t('Videos: one per post, up to 30 seconds. Photos and videos keep their full quality. Add #hashtags in your words.')}</p>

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
        <Button className="w-full" busy={Boolean(busy)} disabled={!text.trim() && files.length === 0} onClick={() => void post()}>
          {busy || t('Post')}
        </Button>
      </div>
    </Sheet>
  )
}
