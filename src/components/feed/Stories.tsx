// Stories: a photo or a short video (up to 15 s) that lasts 24 hours. Seen by people in the same community, and by
// followers and handshakes, depending on the audience chosen. Checked by Haatmilao AI like every post.
import { lazy, Suspense, useCallback, useEffect, useEffectEvent, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Clapperboard, Eye, Plus, Trash2, Volume2, VolumeX, X } from 'lucide-react'
import { useSession } from '../../hooks/useSession'
import { mediaPaths, removePost, signedUrls, videoSeconds, type FeedMedia } from '../../lib/feed'
import { best, hdrScreen, pickTypes } from '../../lib/media'
import { isQuiet, type Extras, type Social } from '../../lib/extras'
import { muteSongs, playSong, stopSong, useSong, wake } from '../../lib/song'
import { useMyPosts } from '../../lib/posting'
import { timeAgo } from '../../lib/format'
import { errorText, supabase } from '../../lib/supabase'
import { Avatar } from '../ui'
import { StoryStage } from './StoryStage'
import { PostExtras } from './PostExtras'
import { PairFace, PairNames } from './PairFace'
import { SongCredit } from './SongBar'
import { t } from '../../lib/i18n'

const StoryEditor = lazy(() => import('./StoryEditor').then((m) => ({ default: m.StoryEditor })))

type Story = { id: string; author_id: string; author_name: string; author_avatar: string | null; media: FeedMedia[]; body: string; created_at: string; expires_at: string; status: string; seen: boolean; extras?: Extras; social?: Social }
type Viewer = { user_id: string; full_name: string; avatar: string | null }
const PHOTO_MS = 6000

/** why a picked file cannot be a story, or null */
async function storyProblem(f: File) {
  if (f.type.startsWith('image/')) return null
  if (!f.type.startsWith('video/')) return 'Use a photo or a video.'
  if ((await videoSeconds(f)) > 16) return 'Story videos are up to 15 seconds.'
  return null
}

/** A button that opens the phone's own gallery, then the story editor. `children` is what the button looks like. */
export function AddStory({ className, label, children }: { className: string; label: string; children: ReactNode }) {
  const { session, circle } = useSession()
  const [files, setFiles] = useState<File[] | null>(null)
  const [error, setError] = useState('')
  const pick = useRef<HTMLInputElement>(null)
  async function choose(list: FileList | null) {
    setError('')
    const good: File[] = []
    for (const f of Array.from(list ?? []).slice(0, 10)) {
      const bad = await storyProblem(f)
      if (bad) setError(t(bad))
      else good.push(f)
    }
    if (pick.current) pick.current.value = ''
    if (good.length) setFiles(good)
  }
  return (
    <>
      <input ref={pick} type="file" accept={pickTypes()} multiple hidden onChange={(e) => void choose(e.target.files)} />
      <button type="button" aria-label={label} className={className} disabled={!circle} onClick={() => pick.current?.click()}>
        {children}
      </button>
      {error && <p role="alert" className="text-xs text-urgent">{error}</p>}
      {files && circle && (
        <Suspense fallback={null}>
          <StoryEditor files={files} circle={circle.id} me={session?.user.id ?? ''} problem={storyProblem} onClose={() => setFiles(null)} />
        </Suspense>
      )}
    </>
  )
}

/** `round` goes up when the feed is loaded again, and the stories with it */
export function Stories({ round = 0 }: { round?: number }) {
  const { session, profile } = useSession()
  const me = session?.user.id ?? ''
  const [list, setList] = useState<Story[]>([])
  const [thumbs, setThumbs] = useState<Record<string, string>>({})
  const [open, setOpen] = useState<string | null>(null) // author id being watched

  const load = useCallback(async () => {
    const { data } = await supabase.rpc('stories_list')
    const rows = (data ?? []) as Story[]
    setList(rows)
    setThumbs(await signedUrls(rows.flatMap((r) => r.media.filter((m) => m.kind === 'photo').map((m) => m.path))))
  }, [])
  useEffect(() => {
    // remove the files of my expired stories, then load the live ones
    void supabase.rpc('cleanup_my_expired_stories').then(({ data }) => {
      const paths = mediaPaths((data ?? []) as FeedMedia[])
      if (paths.length) void supabase.storage.from('feed-media').remove(paths)
    })
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load()
  }, [load, round])
  useMyPosts(useCallback((_id: string, story: boolean) => void (story && load()), [load]))

  const byAuthor = new Map<string, Story[]>()
  for (const s of [...list].sort((a, b) => a.created_at.localeCompare(b.created_at))) byAuthor.set(s.author_id, [...(byAuthor.get(s.author_id) ?? []), s])
  const people = [...byAuthor.entries()].filter(([a]) => a !== me).sort((a, b) => Number(a[1].every((s) => s.seen)) - Number(b[1].every((s) => s.seen)))
  const mine = byAuthor.get(me)

  const ticket = (name: string, photo: string | null, ss: Story[], line: string) => {
    const last = ss[ss.length - 1]
    const pic = last?.media[0]?.path
    return (
      <>
        <span className="st-stub bg-ink-100">
          {pic && thumbs[pic] ? <img src={thumbs[pic]} alt="" className="size-full object-cover" /> : last?.media[0]?.kind === 'video' ? <Clapperboard size={24} aria-hidden /> : <Avatar name={name} photo={photo} size={52} />}
          {last?.social?.mentions.length ? <span className="st-pair"><PairFace author={{ name, photo }} tagged={last.social.mentions} size={28} /></span> : null}
        </span>
        <span className="st-face">
          <span className="truncate text-[15px] font-semibold text-ink-950">{line}</span>
          <span className="truncate text-[13px] text-ink-700">{last ? timeAgo(last.created_at) : t('24 hours')}</span>
        </span>
      </>
    )
  }

  return (
    <section aria-label={t('Stories')} className="mt-4 mb-3">
      <ul className="flex gap-2.5 overflow-x-auto pb-1" style={{ scrollbarWidth: 'none' }}>
        {/* always first, so new stories of others never push it away */}
        <li className="shrink-0">
          <AddStory label={t('Add to your story')} className={mine ? 'st-more' : 'st-ticket glass-lite'}>
            {mine ? <Plus size={22} aria-hidden /> : (
              <>
                <span className="st-stub st-new"><span><Plus size={22} aria-hidden /></span></span>
                <span className="st-face"><span className="truncate text-[15px] font-semibold text-ink-950">{t('My story')}</span><span className="truncate text-[13px] text-ink-700">{t('Photo or video')}</span></span>
              </>
            )}
          </AddStory>
        </li>
        {mine && (
          <li className="shrink-0">
            <button type="button" onClick={() => (wake(), setOpen(me))} aria-label={t('Watch your story')} className="st-ticket glass-lite">{ticket(profile?.full_name ?? '', profile?.avatar ?? null, mine, t('Your story'))}</button>
          </li>
        )}
        {people.map(([a, ss]) => (
          <li key={a} className="shrink-0">
            <button type="button" onClick={() => (wake(), setOpen(a))} aria-label={t('{author_name}\'s story', { author_name: ss[0].author_name })} className={`st-ticket glass-lite ${ss.every((s) => s.seen) ? 'st-seen' : ''}`}>
              {ticket(ss[0].author_name, ss[0].author_avatar, ss, ss[0].author_name.split(' ')[0])}
            </button>
          </li>
        ))}
      </ul>
      {open && byAuthor.get(open) && <Viewer stories={byAuthor.get(open)!} me={me} onClose={() => (setOpen(null), void load())} />}
    </section>
  )
}

let silent = false // the sound button of the last story; stays as it was for the next one

function Viewer({ stories, me, onClose }: { stories: Story[]; me: string; onClose: () => void }) {
  const [i, setI] = useState(0)
  const [url, setUrl] = useState('')
  const [copy, setCopy] = useState('') // shown when this browser cannot open the original
  const [shown, setShown] = useState('') // the address of the picture that is on the screen: only then its time runs
  const [viewers, setViewers] = useState<Viewer[] | null>(null)
  const [gone, setGone] = useState<Set<string>>(new Set())
  const [off, setOff] = useState(silent)
  const [blocked, setBlocked] = useState(false) // this phone did not let the video start with its sound
  const live = stories.filter((s) => !gone.has(s.id))
  const at = Math.min(i, live.length - 1)
  const s = live[at]
  const next = () => (at + 1 < live.length ? setI(at + 1) : onClose())
  const mine = s?.author_id === me
  const song = s?.extras?.song
  const songKey = `story:${s?.id}`
  const sound = useSong(songKey)
  const video = s?.media[0]?.kind === 'video'
  const quiet = isQuiet(s?.extras)
  const canHear = Boolean(song) || (video && !quiet)
  const noSound = off || blocked || sound === 'blocked'
  const asks = canHear && noSound && !off // the phone's choice, not the viewer's: then a big button instead of the small one
  const photoMs = song ? Math.min(15, song.len) * 1000 : PHOTO_MS
  const box = useRef<HTMLDivElement>(null)
  const bar = useRef<HTMLElement>(null)

  useEffect(() => {
    if (!s) return onClose()
    setUrl('')
    setViewers(null)
    const m = s.media[0]
    if (!m) return
    let here = true
    const first = hdrScreen() ? best(m) : m.path
    void signedUrls([m.path, first]).then((u) => {
      if (!here) return // the next story is open already
      setCopy(u[m.path] ?? '')
      setUrl(u[first] ?? u[m.path] ?? '')
    })
    if (!mine) void supabase.rpc('record_story_view', { p_id: s.id }).then()
    else void supabase.rpc('story_viewers', { p_id: s.id }).then(({ data }) => here && setViewers((data ?? []) as Viewer[]))
    return () => void (here = false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s?.id])

  // The line at the top and the change to the next story follow one clock: the time of the video itself, or for a photo the
  // time it was really on the screen (not while it loads, and not while the app is in the background).
  const ready = Boolean(url) && shown === url
  const over = useEffectEvent(next)
  useEffect(() => {
    if (!ready) return
    let before = performance.now(), ms = 0, frame = 0
    const step = (now: number) => {
      ms += Math.min(100, now - before)
      before = now
      const v = box.current?.querySelector('video')
      const share = v ? (Number.isFinite(v.duration) ? v.currentTime / v.duration : 0) : ms / photoMs
      if (bar.current) bar.current.style.transform = `scaleX(${Math.min(1, share || 0)})`
      if (!v && share >= 1) return over()
      frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [ready, s?.id, photoMs])
  useEffect(() => {
    if (!song || !ready) return
    playSong(songKey, song)
    return () => stopSong(songKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [songKey, ready])
  useEffect(() => {
    muteSongs(off)
    return () => muteSongs(false) // songs of posts share the player
  }, [off])
  const key = useEffectEvent((e: KeyboardEvent) => (e.key === 'Escape' ? onClose() : e.key === 'ArrowRight' ? next() : e.key === 'ArrowLeft' && setI(Math.max(0, at - 1))))
  useEffect(() => {
    const k = (e: KeyboardEvent) => key(e)
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [])

  function switchSound() {
    silent = !noSound
    setOff(silent)
    setBlocked(false)
    muteSongs(silent)
    // here, not after the next drawing: an iPhone only allows sound during the tap itself
    const v = box.current?.querySelector('video')
    if (v) v.muted = quiet || silent
    if (!silent) {
      void v?.play().catch(() => undefined)
      if (song && sound !== 'on') playSong(songKey, song)
    }
  }
  async function del() {
    if (!window.confirm(t('Delete this story?'))) return
    try {
      await removePost(s.id)
      setGone(new Set(gone).add(s.id))
    } catch (e) {
      window.alert(errorText(e))
    }
  }
  if (!s) return null
  return createPortal(
    <div ref={box} role="dialog" aria-modal="true" aria-label={t('{author_name}\'s story', { author_name: s.author_name })} className="st-view">
      {url ? (
        <StoryStage key={url} url={url} video={video} muted={quiet || off || blocked} extras={s.extras} tagged={s.social?.mentions} onShown={() => setShown(url)} onBlocked={() => setBlocked(true)} onVideoEnd={next} onBroken={() => (url !== copy ? setUrl(copy) : next())} />
      ) : (
        <div className="grid size-full place-items-center text-sm text-white/80">{s.status === 'pending' && mine ? t('Haatmilao AI is checking your story…') : t('Loading…')}</div>
      )}
      <button type="button" aria-label={t('Previous')} onClick={() => setI(Math.max(0, at - 1))} className="absolute inset-y-0 left-0 z-[1] w-1/3" />
      <button type="button" aria-label={t('Next')} onClick={next} className="absolute inset-y-0 right-0 z-[1] w-1/3" />
      <div className="st-top">
        {/* a new key when a story becomes the current one: the clock writes on that line itself */}
        <div className="st-time" aria-hidden>{live.map((x, n) => <span key={`${x.id}:${n === at}`}><i ref={n === at ? bar : undefined} style={{ transform: `scaleX(${n < at ? 1 : 0})` }} /></span>)}</div>
        <div className="flex items-center gap-2 pt-2">
          <PairFace key={s.id} author={{ name: s.author_name, photo: s.author_avatar }} tagged={s.social?.mentions} size={36} />
          <p className="line-clamp-2 min-w-0 flex-1 text-sm font-semibold leading-5"><PairNames author={s.author_name} tagged={s.social?.mentions} /></p>
          {canHear && !asks && <button type="button" onClick={switchSound} aria-label={noSound ? t('Turn sound on') : t('Turn sound off')} className="grid size-11 place-items-center">{noSound ? <VolumeX size={20} aria-hidden /> : <Volume2 size={20} aria-hidden />}</button>}
          {mine && <button type="button" onClick={() => void del()} aria-label={t('Delete this story')} className="grid size-11 place-items-center"><Trash2 size={18} aria-hidden /></button>}
          <button type="button" onClick={onClose} aria-label={t('Close')} className="grid size-11 place-items-center"><X size={22} aria-hidden /></button>
        </div>
      </div>
      {asks && <button type="button" onClick={switchSound} className="st-sound"><VolumeX size={18} aria-hidden /> {t('Turn sound on')}</button>}
      <div className="st-info" data-scope="dark">
        {s.body && <p className="text-center text-[17px] leading-6">{s.body}</p>}
        <PostExtras key={s.id} post={s.id} extras={s.extras} social={s.social} me={me} />
        {song && <div className="pt-2"><SongCredit song={song} gone={sound === 'gone'} /></div>}
        {mine && (
          <div className="pt-2 text-sm">
            <p className="flex items-center gap-1.5"><Eye size={16} aria-hidden /> {viewers === null ? '…' : t('{length} seen', { length: viewers.length })}{s.status === 'pending' ? t(' · being checked, only you see it') : s.status === 'rejected' ? t(' · not allowed') : ''}</p>
            {viewers && viewers.length > 0 && <p className="mt-1 truncate text-white/80">{viewers.slice(0, 6).map((v) => v.full_name).join(', ')}</p>}
          </div>
        )}
      </div>
    </div>,
    document.body,
  )
}
