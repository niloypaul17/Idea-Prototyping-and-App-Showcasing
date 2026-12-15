// Stories: a photo or a short video (up to 15 s) that lasts 24 hours. Seen by people in the same community, and by
// followers and handshakes, depending on the audience chosen. Checked by Haatmilao AI like every post.
import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, Eye, ImagePlus, Plus, Trash2, X } from 'lucide-react'
import { useSession } from '../../hooks/useSession'
import { AUDIENCES, createPost, removePost, scan, signedUrls, videoSeconds, type Audience } from '../../lib/feed'
import { errorText, supabase } from '../../lib/supabase'
import { Avatar, Button } from '../ui'
import { Sheet } from '../Sheet'

type Story = { id: string; author_id: string; author_name: string; author_avatar: string | null; media: { path: string; kind: 'photo' | 'video' }[]; body: string; created_at: string; expires_at: string; status: string; seen: boolean }
type Viewer = { user_id: string; full_name: string; avatar: string | null }
const PHOTO_MS = 6000

export function Stories() {
  const { session, profile, circle } = useSession()
  const me = session?.user.id ?? ''
  const [list, setList] = useState<Story[]>([])
  const [open, setOpen] = useState<string | null>(null) // author id being watched
  const [adding, setAdding] = useState(false)

  const load = useCallback(async () => {
    const { data } = await supabase.rpc('stories_list')
    setList((data ?? []) as Story[])
  }, [])
  useEffect(() => {
    // remove the files of my expired stories, then load the live ones
    void supabase.rpc('cleanup_my_expired_stories').then(({ data }) => {
      const paths = ((data ?? []) as { path: string }[]).map((m) => m.path)
      if (paths.length) void supabase.storage.from('feed-media').remove(paths)
    })
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load()
  }, [load])

  const byAuthor = new Map<string, Story[]>()
  for (const s of [...list].sort((a, b) => a.created_at.localeCompare(b.created_at))) byAuthor.set(s.author_id, [...(byAuthor.get(s.author_id) ?? []), s])
  const people = [...byAuthor.entries()].filter(([a]) => a !== me).sort((a, b) => Number(a[1].every((s) => s.seen)) - Number(b[1].every((s) => s.seen)))
  const mine = byAuthor.get(me)

  return (
    <section aria-label="Stories" className="mt-4">
      <ul className="flex gap-3 overflow-x-auto pb-1" style={{ scrollbarWidth: 'none' }}>
        <li className="shrink-0">
          <button type="button" onClick={() => (mine ? setOpen(me) : setAdding(true))} aria-label={mine ? 'Your story' : 'Add to your story'} className="flex w-[68px] flex-col items-center gap-1">
            <span className={`relative rounded-full p-[3px] ${mine ? 'bg-accent-strong' : 'bg-ink-300'}`}>
              <span className="block rounded-full border-2 border-paper"><Avatar name={profile?.full_name ?? ''} photo={profile?.avatar} size={52} /></span>
              <span role="presentation" onClick={(e) => (e.stopPropagation(), setAdding(true))} className="absolute -bottom-0.5 -right-0.5 grid size-6 place-items-center rounded-full border-2 border-paper bg-accent text-on-accent"><Plus size={14} aria-hidden /></span>
            </span>
            <span className="w-full truncate text-center text-xs text-ink-900">Your story</span>
          </button>
        </li>
        {people.map(([a, ss]) => (
          <li key={a} className="shrink-0">
            <button type="button" onClick={() => setOpen(a)} aria-label={`${ss[0].author_name}'s story`} className="flex w-[68px] flex-col items-center gap-1">
              <span className={`rounded-full p-[3px] ${ss.every((s) => s.seen) ? 'bg-ink-300' : 'bg-accent-strong'}`}>
                <span className="block rounded-full border-2 border-paper"><Avatar name={ss[0].author_name} photo={ss[0].author_avatar} size={52} /></span>
              </span>
              <span className="w-full truncate text-center text-xs text-ink-900">{ss[0].author_name.split(' ')[0]}</span>
            </button>
          </li>
        ))}
      </ul>
      {open && byAuthor.get(open) && <Viewer stories={byAuthor.get(open)!} me={me} onClose={() => (setOpen(null), void load())} />}
      {adding && circle && <AddStory circle={circle.id} me={me} onClose={() => setAdding(false)} onDone={() => void load()} />}
    </section>
  )
}

function Viewer({ stories, me, onClose }: { stories: Story[]; me: string; onClose: () => void }) {
  const [i, setI] = useState(0)
  const [url, setUrl] = useState('')
  const [viewers, setViewers] = useState<Viewer[] | null>(null)
  const [gone, setGone] = useState<Set<string>>(new Set())
  const live = stories.filter((s) => !gone.has(s.id))
  const s = live[Math.min(i, live.length - 1)]
  const next = useCallback(() => (i + 1 < live.length ? setI(i + 1) : onClose()), [i, live.length, onClose])
  const mine = s?.author_id === me
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  useEffect(() => {
    if (!s) return onClose()
    setUrl('')
    setViewers(null)
    const m = s.media[0]
    if (!m) return
    void signedUrls([m.path]).then((u) => setUrl(u[m.path] ?? ''))
    if (!mine) void supabase.rpc('record_story_view', { p_id: s.id })
    else void supabase.rpc('story_viewers', { p_id: s.id }).then(({ data }) => setViewers((data ?? []) as Viewer[]))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s?.id])
  useEffect(() => {
    if (!s || s.media[0]?.kind === 'video' || !url) return
    timer.current = setTimeout(next, PHOTO_MS)
    return () => clearTimeout(timer.current)
  }, [s, url, next])
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' ? onClose() : e.key === 'ArrowRight' ? next() : e.key === 'ArrowLeft' && setI((x) => Math.max(0, x - 1))
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [next, onClose])

  async function del() {
    if (!window.confirm('Delete this story?')) return
    try {
      await removePost(s.id)
      setGone(new Set(gone).add(s.id))
    } catch (e) {
      window.alert(errorText(e))
    }
  }
  if (!s) return null
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={`${s.author_name}'s story`} className="fixed inset-0 z-[2000] flex flex-col bg-black text-white">
      <div className="flex gap-1 px-3 pt-[calc(10px+env(safe-area-inset-top))]" aria-hidden>
        {live.map((x, n) => <span key={x.id} className="h-[3px] flex-1 overflow-hidden rounded-full bg-white/30"><span className="block h-full bg-white" style={{ width: n < i ? '100%' : n === i ? '100%' : '0', transition: n === i && s.media[0]?.kind === 'photo' ? `width ${PHOTO_MS}ms linear` : undefined, transform: n === i && s.media[0]?.kind === 'photo' && !url ? 'scaleX(0)' : undefined, transformOrigin: 'left' }} /></span>)}
      </div>
      <div className="flex items-center gap-2 px-3 py-2">
        <Avatar name={s.author_name} photo={s.author_avatar} size={36} />
        <p className="min-w-0 flex-1 truncate text-sm font-semibold">{s.author_name}</p>
        {mine && <button type="button" onClick={() => void del()} aria-label="Delete this story" className="grid size-10 place-items-center"><Trash2 size={18} aria-hidden /></button>}
        <button type="button" onClick={onClose} aria-label="Close" className="grid size-10 place-items-center"><X size={22} aria-hidden /></button>
      </div>
      <div className="relative min-h-0 flex-1">
        {s.media[0]?.kind === 'video' && url ? (
          <video key={url} src={url} autoPlay playsInline onEnded={next} className="size-full object-contain" aria-label="Story video" />
        ) : url ? (
          <img src={url} alt="Story" className="size-full object-contain" />
        ) : (
          <div className="grid size-full place-items-center text-sm text-white/80">{s.status === 'pending' && mine ? 'Haatmilao AI is checking your story…' : 'Loading…'}</div>
        )}
        <button type="button" aria-label="Previous" onClick={() => setI((x) => Math.max(0, x - 1))} className="absolute inset-y-0 left-0 w-1/3" />
        <button type="button" aria-label="Next" onClick={next} className="absolute inset-y-0 right-0 w-1/3" />
        {s.body && <p className="absolute inset-x-4 bottom-6 rounded-[12px] bg-black/55 px-3 py-2 text-center text-[17px] leading-6">{s.body}</p>}
      </div>
      {mine && (
        <div className="px-4 pb-[calc(12px+env(safe-area-inset-bottom))] pt-2 text-sm">
          <p className="flex items-center gap-1.5"><Eye size={16} aria-hidden /> {viewers === null ? '…' : `${viewers.length} seen`}{s.status === 'pending' ? ' · being checked, only you see it' : s.status === 'rejected' ? ' · not allowed' : ''}</p>
          {viewers && viewers.length > 0 && <p className="mt-1 truncate text-white/80">{viewers.slice(0, 6).map((v) => v.full_name).join(', ')}</p>}
        </div>
      )}
    </div>,
    document.body,
  )
}

function AddStory({ circle, me, onClose, onDone }: { circle: string; me: string; onClose: () => void; onDone: () => void }) {
  const [file, setFile] = useState<File | null>(null)
  const [text, setText] = useState('')
  const [audience, setAudience] = useState<Audience>('community')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState('')
  const pick = useRef<HTMLInputElement>(null)

  async function choose(f: File | undefined) {
    setError('')
    if (!f) return
    if (!f.type.startsWith('image/')) {
      if (!['video/mp4', 'video/webm'].includes(f.type)) return setError('Use a photo, or an MP4 or WebM video.')
      if (f.size > 10 * 1024 * 1024) return setError('The video is over 10 MB. Trim it or record it at a lower quality.')
      if ((await videoSeconds(f)) > 16) return setError('Story videos are up to 15 seconds.')
    }
    setFile(f)
  }
  async function post() {
    if (!file || busy) return
    setBusy(true)
    setError('')
    try {
      const r = await createPost({ circle, body: text, audience, files: [file], me, story: true })
      if (r.status === 'pending') void scan(r.id)
      setResult(r.status === 'published' ? 'Your story is live for 24 hours.' : r.status === 'rejected' ? `${r.reason} Only you can see it.` : 'Haatmilao AI is busy. Only you see the story until it is checked.')
      onDone()
    } catch (e) {
      setError(errorText(e))
    }
    setBusy(false)
  }
  if (result)
    return (
      <Sheet title="Story" onClose={onClose}>
        <p role="status" className="text-[15px] leading-6 text-ink-900">{result}</p>
        <Button className="mt-4 w-full" onClick={onClose}><Check size={18} aria-hidden /> Done</Button>
      </Sheet>
    )
  return (
    <Sheet title="Add to your story" subtitle="Disappears after 24 hours" onClose={onClose}>
      <div className="space-y-3">
        <input ref={pick} type="file" accept="image/*,video/mp4,video/webm" hidden onChange={(e) => void choose(e.target.files?.[0])} />
        <Button kind="secondary" className="w-full" onClick={() => pick.current?.click()}><ImagePlus size={18} aria-hidden /> {file ? file.name.slice(0, 28) : 'Choose a photo or video'}</Button>
        <label className="block">
          <span className="sr-only">Words on your story</span>
          <input value={text} maxLength={200} onChange={(e) => setText(e.target.value)} placeholder="Add a few words (optional)" className="h-12 w-full rounded-[12px] border border-ink-300 bg-surface px-3 text-[16px] text-ink-950 placeholder:text-ink-500" />
        </label>
        <fieldset>
          <legend className="mb-1.5 text-[13px] font-medium text-ink-700">Who can see it?</legend>
          <div className="space-y-1.5">
            {AUDIENCES.filter((a) => a.id !== 'private').map((a) => (
              <button key={a.id} type="button" aria-pressed={audience === a.id} onClick={() => setAudience(a.id)} className={`flex min-h-11 w-full items-center gap-3 rounded-[12px] px-3 text-left text-[15px] ${audience === a.id ? 'bg-accent-tint text-accent-strong ring-1 ring-accent-strong/50' : 'glass-lite text-ink-900'}`}>
                <a.icon size={18} aria-hidden /> {a.label}
              </button>
            ))}
          </div>
        </fieldset>
        <p className="text-xs leading-5 text-ink-700">Haatmilao AI checks stories before others see them.</p>
        {error && <p role="alert" className="text-sm text-urgent">{error}</p>}
        <Button className="w-full" busy={busy} disabled={!file} onClick={() => void post()}>Share story</Button>
      </div>
    </Sheet>
  )
}
