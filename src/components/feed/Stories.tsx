// Stories: a photo or a video that lasts 24 hours. Who sees it is chosen each time
// (AudiencePick); the row follows the community chosen at the top. Checked by Haatmilao AI like every post.
import { lazy, Suspense, useCallback, useEffect, useEffectEvent, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { ChevronDown, Clapperboard, Eye, ImagePlus, Trash2, Type, Volume2, VolumeX, X } from 'lucide-react'
import { useSession } from '../../hooks/useSession'
import { REACTIONS, mediaPaths, react, removePost, playList, type FeedMedia, type ReactionKind } from '../../lib/feed'
import { signedUrls } from '../../lib/mediaLinks'
import { best, hdrScreen, pickTypes } from '../../lib/media'
import { filterCss, isQuiet, type Extras, type Social } from '../../lib/extras'
import { muteSongs, playSong, stopSong, useSong, wake } from '../../lib/song'
import { useMyPosts } from '../../lib/posting'
import { timeAgo } from '../../lib/format'
import { errorText, supabase } from '../../lib/supabase'
import { PAPERS, paperFile } from '../../lib/papers'
import { Avatar } from '../ui'
import { Sheet } from '../Sheet'
import { AddScene } from './AddScene'
import { ReactionBar, ReactionBurst } from './ReactionBar'
import { ReactionFace } from './ReactionFace'
import { StoryLive, isLive } from './StoryLive'
import { StoryStage } from './StoryStage'
import { VeilButton } from './Veil'
import { useHoldZone } from '../../hooks/useHoldZone'
import { useSwipeDown } from '../../hooks/useSwipeDown'
import { Fast, shareOf, videoIn, type Piece } from './PartsPlayer'
import { PostExtras } from './PostExtras'
import { PairFace, PairNames } from './PairFace'
import { SongCredit } from './SongBar'
import { t } from '../../lib/i18n'

const StoryEditor = lazy(() => import('./StoryEditor').then((m) => ({ default: m.StoryEditor })))

type Story = { id: string; author_id: string; author_name: string; author_avatar: string | null; media: FeedMedia[]; body: string; created_at: string; expires_at: string; status: string; seen: boolean; extras?: Extras; social?: Social; my_reaction?: string | null }
type Viewer = { user_id: string; full_name: string; avatar: string | null; reaction?: string | null }
const PHOTO_MS = 6000
/** the picture on a ticket: the small one, of a video its first picture */
const thumb = (m: FeedMedia) => m.low ?? (m.kind === 'photo' ? m.path : undefined)

/** A button that opens the phone's own gallery, then the story editor. `children` is what the button looks like. */
export function AddStory({ className, label, children }: { className: string; label: string; children: ReactNode }) {
  const { session } = useSession()
  const [files, setFiles] = useState<File[] | null>(null)
  const [asking, setAsking] = useState(false) // a photo or video, or only words
  const [paper, setPaper] = useState<string>()
  const [error, setError] = useState('')
  const pick = useRef<HTMLInputElement>(null)
  function choose(list: FileList | null) {
    setError('')
    const good: File[] = []
    for (const f of Array.from(list ?? []).slice(0, 10)) {
      const bad = /^(image|video)\//.test(f.type) ? null : 'Use a photo or a video.'
      if (bad) setError(t(bad))
      else good.push(f)
    }
    if (pick.current) pick.current.value = ''
    if (good.length) (setAsking(false), setPaper(undefined), setFiles(good))
  }
  async function words() {
    setError('')
    try {
      const id = PAPERS[0].id
      const file = await paperFile(id)
      setAsking(false)
      setPaper(id)
      setFiles([file])
    } catch (e) {
      setError(t(errorText(e)))
    }
  }
  return (
    <>
      <input ref={pick} type="file" accept={pickTypes()} multiple hidden onChange={(e) => choose(e.target.files)} />
      <button type="button" aria-label={label} className={className} onClick={() => setAsking(true)}>
        {children}
      </button>
      {error && <p role="alert" className="text-xs text-urgent">{error}</p>}
      {asking && (
        <Sheet title={t('New story')} onClose={() => setAsking(false)}>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" className="glass-lite flex min-h-24 flex-col items-center justify-center gap-2 rounded-2xl p-2 text-sm font-medium text-ink-950" onClick={() => pick.current?.click()}><ImagePlus size={24} aria-hidden /> {t('Photo or video')}</button>
            <button type="button" className="glass-lite flex min-h-24 flex-col items-center justify-center gap-2 rounded-2xl p-2 text-sm font-medium text-ink-950" onClick={() => void words()}><Type size={24} aria-hidden /> {t('Words')}</button>
          </div>
        </Sheet>
      )}
      {files && (
        <Suspense fallback={null}>
          <StoryEditor files={files} me={session?.user.id ?? ''} paper={paper} onClose={() => setFiles(null)} />
        </Suspense>
      )}
    </>
  )
}

/** `round` goes up when the feed is loaded again, and the stories with it */
export function Stories({ round = 0 }: { round?: number }) {
  const { session, profile, chosen } = useSession()
  const circle = chosen?.id ?? null
  const me = session?.user.id ?? ''
  const [list, setList] = useState<Story[]>([])
  const [thumbs, setThumbs] = useState<Record<string, string>>({})
  const [open, setOpen] = useState<string | null>(null) // author id being watched

  const load = useCallback(async () => {
    const { data } = await supabase.rpc('stories_list', circle ? { p_circle: circle } : {})
    const rows = (data ?? []) as Story[]
    setList(rows)
    setThumbs(await signedUrls(rows.flatMap((r) => r.media.map(thumb).filter((p) => p !== undefined))))
  }, [circle])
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
    const pic = last?.media[0] && thumb(last.media[0])
    return (
      <>
        <span className="st-stub bg-ink-100">
          {pic && thumbs[pic] ? <img src={thumbs[pic]} alt="" className={`size-full object-cover ${last.extras?.blur && last.author_id !== me ? 'blur-xl' : ''}`} /> : last?.media[0]?.kind === 'video' ? <Clapperboard size={24} aria-hidden /> : <Avatar name={name} photo={photo} size={52} />}
          {last?.media[0]?.kind === 'video' && !(last.extras?.blur && last.author_id !== me) && <Peek key={last.id} path={playList(last.media[0])[0].p} filter={filterCss(last.extras?.filter)} />}
          {last?.social?.mentions.length ? <span className="st-pair"><PairFace author={{ name, photo }} tagged={last.social.mentions} size={28} /></span> : null}
        </span>
        <span className="st-face">
          <span className="truncate text-sm font-semibold text-ink-950">{line}</span>
          <span className="truncate text-xs text-ink-700">{last ? timeAgo(last.created_at) : t('24 hours')}</span>
        </span>
      </>
    )
  }

  return (
    <section aria-label={t('Stories')} className="mt-4 mb-4">
      <ul className="flex gap-2 overflow-x-auto pb-1" style={{ scrollbarWidth: 'none' }}>
        {/* always first, so new stories of others never push it away */}
        <li className="shrink-0">
          <AddStory label={t('Add to your story')} className={mine ? 'st-more' : 'st-ticket glass-lite'}>
            {mine ? <AddScene /> : (
              <>
                <span className="st-stub st-new"><AddScene /></span>
                <span className="st-face"><span className="truncate text-sm font-semibold text-ink-950">{t('My story')}</span><span className="truncate text-xs text-ink-700">{t('Photo, video, words')}</span></span>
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

const PEEK = 4 // seconds
/** The first seconds of a video story, again and again and without sound, while its ticket is on the screen. Until it plays (or when
 *  this phone saves data or wants less motion) the picture under it is seen. */
function Peek({ path, filter }: { path: string; filter?: string }) {
  const film = useRef<HTMLVideoElement>(null)
  const [near, setNear] = useState(false) // was on the screen once: nothing is loaded before that
  const [url, setUrl] = useState('')
  const [plays, setPlays] = useState(false)
  useEffect(() => {
    const el = film.current!
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || (navigator as { connection?: { saveData?: boolean } }).connection?.saveData) return
    const watch = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) (setNear(true), void el.play().catch(() => undefined))
      else el.pause()
    }, { threshold: 0.5 })
    watch.observe(el)
    return () => watch.disconnect()
  }, [])
  useEffect(() => {
    if (near) void signedUrls([path]).then((u) => setUrl(u[path] ?? ''))
  }, [near, path])
  return (
    <video
      ref={film}
      src={url || undefined}
      muted
      playsInline
      loop
      autoPlay
      preload="metadata"
      aria-hidden
      tabIndex={-1}
      className={`st-peek ${plays ? 'is-on' : ''}`}
      style={{ filter }}
      onPlaying={(e) => setPlays(e.currentTarget.videoWidth > 0)}
      onTimeUpdate={(e) => e.currentTarget.currentTime > PEEK && (e.currentTarget.currentTime = 0)}
      onError={() => setPlays(false)}
    />
  )
}

let silent = false // the sound button of the last story; stays as it was for the next one

function Viewer({ stories, me, onClose }: { stories: Story[]; me: string; onClose: () => void }) {
  const [i, setI] = useState(0)
  // The address of the file, and its copy for a browser that cannot open the original. It carries the id of its story: the
  // next story must never be drawn with the address of the one before (a photo's address in a video counts as broken).
  const [link, setLink] = useState<{ id: string; url: string; copy: string; still?: string; pieces?: Piece[]; copies?: Piece[] }>({ id: '', url: '', copy: '' })
  const [shown, setShown] = useState('') // the address of the picture that is on the screen: only then its time runs
  const [viewers, setViewers] = useState<Viewer[] | null>(null)
  const [gone, setGone] = useState<Set<string>>(new Set())
  const [off, setOff] = useState(silent)
  const [blocked, setBlocked] = useState(false) // this phone did not let the video start with its sound
  const [given, setGiven] = useState<Record<string, string | null>>({}) // my reactions since the list was loaded
  const [burst, setBurst] = useState<{ kind: ReactionKind; n: number } | null>(null)
  const [held, setHeld] = useState(false) // a finger is choosing a reaction, or rests on the story
  const [fast, setFast] = useState(false)
  const [who, setWho] = useState(false) // my story: the list of people is open
  const [failed, setFailed] = useState('')
  const [opened, setOpened] = useState<Set<string>>(new Set()) // marked by the AI, and tapped
  const [writing, setWriting] = useState(false) // an answer to a question on the story
  const rest = held || who || writing // the story waits
  const live = stories.filter((s) => !gone.has(s.id))
  const at = Math.min(i, live.length - 1)
  const s = live[at]
  const { url, copy, pieces, copies } = link.id === s?.id ? link : { url: '', copy: '', pieces: undefined, copies: undefined }
  const next = () => (at + 1 < live.length ? setI(at + 1) : onClose())
  const mine = s?.author_id === me
  const veil = !mine && s && !opened.has(s.id) ? s.extras?.blur : undefined // nothing of it plays or counts before the tap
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
  useSwipeDown(box, onClose)
  // holding: the side of a video plays it twice as fast, everywhere else the story waits
  useHoldZone(box, '.st-top, .st-info, .st-sound, .st-veil, .st-card, .app-sheet', (side) => {
    if (!ready) return
    if (side && video) return setFast(true), () => setFast(false)
    return setHeld(true), () => setHeld(false)
  })

  useEffect(() => {
    if (!s) return onClose()
    setViewers(null)
    setWho(false)
    setHeld(false)
    setWriting(false)
    setBurst(null)
    setFailed('')
    const m = s.media[0]
    if (!m) return
    let here = true
    const first = hdrScreen() ? best(m) : m.path
    void signedUrls([...playList(m), ...playList(m, first)].map((x) => x.p).concat(m.low ?? [])).then((u) => {
      if (!here) return // the next story is open already
      const film = (path: string) => {
        const list = playList(m, path)
        return list.length > 1 && list.every((x) => u[x.p]) ? list.map((x) => ({ url: u[x.p], s: x.s })) : undefined
      }
      setLink({ id: s.id, url: u[first] ?? u[m.path] ?? '', copy: u[m.path] ?? '', still: m.low ? u[m.low] : m.kind === 'photo' ? u[m.path] : undefined, pieces: film(u[first] ? first : m.path), copies: film(m.path) })
    })
    if (!mine) void supabase.rpc('record_story_view', { p_id: s.id }).then()
    else void supabase.rpc('story_viewers', { p_id: s.id }).then(({ data }) => here && setViewers((data ?? []) as Viewer[]))
    return () => void (here = false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s?.id])

  // The line at the top and the change to the next story follow one clock: the time of the video itself, or for a photo the
  // time it was really on the screen (not while it loads, and not while the app is in the background).
  const ready = Boolean(url) && shown === url && !veil
  const over = useEffectEvent(next)
  const waits = useEffectEvent(() => rest)
  useEffect(() => {
    if (!ready) return
    let before = performance.now(), ms = 0, frame = 0
    const step = (now: number) => {
      if (!waits()) ms += Math.min(100, now - before)
      before = now
      const v = videoIn(box.current)
      const share = v ? shareOf(v) : ms / photoMs
      if (bar.current) bar.current.style.transform = `scaleX(${Math.min(1, share || 0)})`
      if (!v && share >= 1) return over()
      frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [ready, s?.id, photoMs])
  useEffect(() => {
    const v = rest ? videoIn(box.current) : null
    if (!v) return
    v.pause()
    return () => void (v.isConnected && v.play().catch(() => undefined))
  }, [rest])
  useEffect(() => {
    if (!held) return
    const up = () => setHeld(false)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
    return () => {
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
    }
  }, [held])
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
  const key = useEffectEvent((e: KeyboardEvent) => ((e.target as HTMLElement).tagName === 'INPUT' && e.key !== 'Escape' ? undefined : e.key === 'Escape' ? onClose() : e.key === 'ArrowRight' ? next() : e.key === 'ArrowLeft' && setI(Math.max(0, at - 1))))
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
    const v = videoIn(box.current)
    if (v) v.muted = quiet || silent
    if (!silent) {
      void v?.play().catch(() => undefined)
      if (song && sound !== 'on') playSong(songKey, song)
    }
  }
  const mineNow = s && (s.id in given ? given[s.id] : (s.my_reaction ?? null))
  async function give(kind: ReactionKind) {
    const id = s.id, before = mineNow ?? null, now = before === kind ? null : kind
    setFailed('')
    setGiven((g) => ({ ...g, [id]: now }))
    setBurst(now && ((b) => ({ kind, n: (b?.n ?? 0) + 1 }))(burst))
    try {
      await react(id, kind) // the same one again takes it back, like on posts
    } catch (e) {
      setGiven((g) => ({ ...g, [id]: before }))
      setBurst(null)
      setFailed(errorText(e))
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
      {veil ? (
        <div className="st-veil">
          {link.id === s.id && link.still && <img src={link.still} alt="" />}
          <VeilButton onOpen={() => setOpened(new Set(opened).add(s.id))} />
        </div>
      ) : url ? (
        <StoryStage key={url} url={url} pieces={pieces} video={video} muted={quiet || off || blocked} speed={fast ? 2 : 1} extras={s.extras} tagged={s.social?.mentions} onShown={() => setShown(url)} onBlocked={() => setBlocked(true)} onVideoEnd={next} onBroken={() => (url !== copy ? setLink({ ...link, url: copy, pieces: copies }) : next())} />
      ) : (
        <div className="grid size-full place-items-center text-sm text-white/80">{s.status === 'pending' && mine ? t('Haatmilao AI is checking your story…') : t('Loading…')}</div>
      )}
      {fast && <Fast />}
      <button type="button" aria-label={t('Previous')} onClick={() => setI(Math.max(0, at - 1))} className="absolute inset-y-0 left-0 z-[1] w-1/3" />
      <button type="button" aria-label={t('Next')} onClick={next} className="absolute inset-y-0 right-0 z-[1] w-1/3" />
      {url && ready && s.extras?.overlays?.some(isLive) && <StoryLive key={s.id} id={s.id} overlays={s.extras.overlays} mine={mine} state={s.social?.story} onRest={setWriting} />}
      <div className="st-top">
        {/* a new key when a story becomes the current one: the clock writes on that line itself */}
        <div className="st-time" aria-hidden>{live.map((x, n) => <span key={`${x.id}:${n === at}`}><i ref={n === at ? bar : undefined} style={{ transform: `scaleX(${n < at ? 1 : 0})` }} /></span>)}</div>
        <div className="flex items-center gap-2 pt-2">
          <PairFace key={s.id} author={{ name: s.author_name, photo: s.author_avatar }} tagged={s.social?.mentions} size={36} />
          <p className="line-clamp-2 min-w-0 flex-1 text-sm font-semibold leading-5"><PairNames author={s.author_name} tagged={s.social?.mentions} /> <Age iso={s.created_at} /></p>
          {canHear && !asks && !veil && <button type="button" onClick={switchSound} aria-label={noSound ? t('Turn sound on') : t('Turn sound off')} className="grid size-11 place-items-center">{noSound ? <VolumeX size={20} aria-hidden /> : <Volume2 size={20} aria-hidden />}</button>}
          {mine && <button type="button" onClick={() => void del()} aria-label={t('Delete this story')} className="grid size-11 place-items-center"><Trash2 size={18} aria-hidden /></button>}
          <button type="button" onClick={onClose} aria-label={t('Close')} className="grid size-11 place-items-center"><X size={22} aria-hidden /></button>
        </div>
      </div>
      {asks && !veil && <button type="button" onClick={switchSound} className="st-sound"><VolumeX size={18} aria-hidden /> {t('Turn sound on')}</button>}
      {burst && <span key={burst.n} className="st-given" onAnimationEnd={(e) => e.target === e.currentTarget && setBurst(null)} aria-hidden><span className="rx-play"><ReactionFace kind={burst.kind} size={92} /></span><ReactionBurst kind={burst.kind} /></span>}
      <div className="st-info" data-scope="dark">
        {mine && s.extras?.blur && <p className="text-center text-sm leading-5">{t('Others see this blurred until they tap it, because it may show nudity.')}</p>}
        {s.body && !veil && <p className="text-center text-base leading-6">{s.body}</p>}
        {!veil && <PostExtras key={s.id} post={s.id} extras={s.extras} social={s.social} me={me} />}
        {song && <div className="pt-2"><SongCredit song={song} gone={sound === 'gone'} /></div>}
        {/* the database without reactions on stories sends no my_reaction */}
        {!mine && s.status === 'published' && s.my_reaction !== undefined && (
          <div onPointerDown={() => setHeld(true)}>
            <ReactionBar key={`${s.id}:${mineNow}`} mine={mineNow} onPick={(k) => void give(k)} className="st-react" />
            {failed && <p role="alert" className="pt-1 text-center text-sm">{failed}</p>}
          </div>
        )}
        {mine && <Seen key={s.id} story={s} viewers={viewers} open={who} onOpen={setWho} note={s.status === 'pending' ? t(' · being checked, only you see it') : s.status === 'rejected' ? t(' · not allowed') : ''} />}
      </div>
    </div>,
    document.body,
  )
}

/** How long ago, kept right while the story is open. */
function Age({ iso }: { iso: string }) {
  const [, tick] = useState(0)
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 60_000)
    return () => clearInterval(id)
  }, [])
  return <time dateTime={iso} className="whitespace-nowrap font-normal text-white/85">{timeAgo(iso)}</time>
}

/** Under my own story: how many saw it, which reactions came, and (tapped open) who gave which. */
function Seen({ story, viewers, open, onOpen, note }: { story: Story; viewers: Viewer[] | null; open: boolean; onOpen: (open: boolean) => void; note: string }) {
  const ask = story.extras?.overlays ?? []
  const asked = ask.some((o) => o.t === 'poll' || o.t === 'question')
  const [answers, setAnswers] = useState<{ user_id: string; kind: string; choice: number | null; body: string }[]>([])
  useEffect(() => {
    if (asked) void supabase.rpc('story_answers_of', { p_id: story.id }).then(({ data }) => setAnswers(data ?? []))
  }, [asked, story.id])
  const said = (user: string) => answers.filter((a) => a.user_id === user).map((a) => (a.kind === 'poll' ? ask.find((o) => o.t === 'poll')?.o?.[a.choice ?? 0] : a.body)).filter(Boolean)
  const kinds = REACTIONS.filter((r) => viewers?.some((v) => v.reaction === r.kind))
  return (
    <div className="pt-1 text-sm">
      <button type="button" disabled={!viewers?.length} aria-expanded={open} onClick={() => onOpen(!open)} className="flex min-h-11 w-full items-center gap-2 text-left">
        <Eye size={16} aria-hidden /> <span>{viewers === null ? '…' : t('{length} seen', { length: viewers.length })}{note}</span>
        <span className="ml-1 flex -space-x-1">{kinds.map((r) => <ReactionFace key={r.kind} kind={r.kind} size={20} label={t(r.label)} />)}</span>
        {Boolean(viewers?.length) && <ChevronDown size={18} className={`ml-auto transition-transform ${open ? '' : 'rotate-180'}`} aria-hidden />}
      </button>
      {open && (
        <ul className="st-people">
          {viewers?.map((v) => {
            const r = REACTIONS.find((x) => x.kind === v.reaction)
            return (
              <li key={v.user_id} className="flex min-h-11 items-center gap-2">
                <Avatar name={v.full_name} photo={v.avatar} size={32} />
                <span className="min-w-0 flex-1 text-sm"><span className="block truncate">{v.full_name}</span>{said(v.user_id).map((x) => <span key={x} className="block text-sm leading-5 break-words text-white/85">{x}</span>)}</span>
                {r && <ReactionFace kind={r.kind} size={26} label={t(r.label)} />}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
