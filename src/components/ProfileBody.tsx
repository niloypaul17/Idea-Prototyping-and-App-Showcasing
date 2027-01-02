// A profile as a "community passport": cover with the photo in a bubble on its left, who you are and your links,
// a ticket stub with your numbers, Proof of Help as a route line, then posts and photos.
// Private accounts show only the top to people who are not handshakes or approved followers.
import { ErrorBoundary } from './ErrorBoundary'
import { Windowed } from './Windowed'
import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { Bookmark, BadgeCheck, Briefcase, CalendarDays, Link as LinkIcon, Lock, MapPin, PenLine, Plus, Settings as SettingsIcon } from 'lucide-react'
import { Link } from 'react-router'
import { useSession } from '../hooks/useSession'
import { Avatar, EmptyState, LoadFailed, Spinner } from './ui'
import { PersonActions } from './PersonActions'
import { PostCard } from './feed/PostCard'
import { Composer } from './feed/Composer'
import { AddStory } from './feed/Stories'
import { ProfileEdit } from './ProfileEdit'
import { SharePost, type Share } from './feed/SharePost'
import { extrasReady, loadFeed, type FeedRow } from '../lib/feed'
import { signedUrls } from '../lib/mediaLinks'
import { addMyPost, useMyPosts } from '../lib/posting'
import { getProfile, type ProfileView } from '../lib/people'
import { avatarUrl } from '../lib/avatars'
import { CATEGORIES } from '../lib/categories'
import { badId, errorText, supabase } from '../lib/supabase'
import { plural } from '../lib/format'
import { locale, num, t } from '../lib/i18n'

type Help = { category: keyof typeof CATEGORIES; minutes: number; done_at: string | null }
const chip = 'inline-flex min-h-8 items-center gap-2 rounded-xl bg-surface/70 px-2 text-sm text-ink-900'

export function ProfileBody({ id, me, proof, footer }: { id: string; me: string; proof?: ReactNode; footer?: ReactNode }) {
  const { profile: mine } = useSession()
  const [p, setP] = useState<ProfileView | null | undefined>(undefined)
  const [rows, setRows] = useState<FeedRow[] | null>(null)
  const [more, setMore] = useState(false)
  const [error, setError] = useState('')
  const [pics, setPics] = useState<Record<string, string>>({})
  const [ready, setReady] = useState(false)
  const [editing, setEditing] = useState(false)
  const [composing, setComposing] = useState(false)
  const [share, setShare] = useState<Share | null>(null) // a change of my profile, ready to post
  const [points, setPoints] = useState<number | null>(null)
  const [helps, setHelps] = useState<Help[]>([])
  const [gone, setGone] = useState('') // the profile itself did not load
  const own = id === me

  const who = useCallback(() => getProfile(id).then((x) => (setP(x), setGone('')), (e) => (badId(e) ? setP(null) : setGone(errorText(e)))), [id])
  useEffect(() => {
    void who()
    void extrasReady().then(setReady)
    // points are private: only ever asked for, and shown, on my own page
    if (own) void supabase.rpc('my_credits').then(({ data }) => setPoints(typeof data === 'number' ? data : null))
    else void supabase.rpc('proof_of_help', { p_user: id }).then(({ data }) => setHelps((data ?? []) as Help[]))
  }, [who, own, id])

  const load = useCallback(async (before?: string) => {
    try {
      const page = await loadFeed('author', null, before, id)
      setRows((r) => (before ? [...(r ?? []), ...page] : page))
      setMore(page.length === 10)
      setError('')
    } catch (e) {
      setError(errorText(e))
    }
  }, [id])
  useEffect(() => {
    if (p?.can_view) void load()
  }, [p?.can_view, load])
  useMyPosts(useCallback((post: string, story: boolean) => void (own && !story && addMyPost(post, setRows, () => true)), [own]))

  const photos = (rows ?? []).filter((r) => own || !r.extras?.blur).flatMap((r) => r.media.filter((m) => m.kind === 'photo').map((m) => m.low ?? m.path))
  useEffect(() => {
    if (photos.length) void signedUrls(photos).then(setPics)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows])

  if (p === undefined && gone) return <LoadFailed error={gone} again={() => (setGone(''), void who())} />
  if (p === undefined) return <Spinner label={t('Loading the profile')} rows={1} shape="profile" />
  if (p === null) return <EmptyState title={t('Person not found')}>{t('They may have left, or you may not be able to see them.')}</EmptyState>

  const cover = avatarUrl(p.cover)
  const first = p.full_name.split(' ')[0]
  // an older database cannot tell another person's helps: leave the number out, do not show a false 0
  const helped = p.helps ?? (own ? mine?.helps_given : undefined)
  const stats: [string, number][] = [...(helped === undefined ? [] : [['Helps', helped] as [string, number]]), ['Handshakes', p.handshakes], ...(own && points !== null ? [['Points', points] as [string, number]] : [['Posts', p.posts] as [string, number]])]
  const heading = 'mb-2 text-sm font-semibold text-ink-950'

  return (
    <div className="space-y-4 lg:grid lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)] lg:items-start lg:gap-6 lg:space-y-0">
      <div>
        {/* only the cover is shifted right, to leave room for the photo half outside it; the rest stays full width */}
        <div className="relative ml-8">
          <span className="absolute -left-11 top-1/2 z-10 -translate-y-1/2 rounded-full"><Avatar name={p.full_name} photo={p.avatar} size={88} /></span>
          {/* the cover's side curves round the photo like a bubble */}
          <div className="aspect-[2/1] max-h-48 w-full overflow-hidden rounded-t-2xl bg-gradient-to-br from-accent-strong/30 to-accent-tint" style={{ mask: 'radial-gradient(circle 52px at 0 50%, #0000 98%, #000)' }}>
            {cover && <img src={cover} alt="" className="size-full object-cover" />}
          </div>
        </div>
      <div className="glass-strong overflow-hidden rounded-2xl rounded-tr-none">
        <div className="px-4 pb-4">
          {own && (
            <div className="mt-4 flex flex-wrap justify-end gap-2">
              <Link to="/saved" className="btn-glass h-11 gap-2 px-4 text-sm"><Bookmark size={15} aria-hidden /> {t('Saved')}</Link>
              {ready ? (
                <button type="button" onClick={() => setEditing(true)} className="btn-glass h-11 gap-2 px-4 text-sm"><PenLine size={15} aria-hidden /> {t('Edit profile')}</button>
              ) : (
                <Link to="/settings/profile" className="btn-glass h-11 gap-2 px-4 text-sm"><SettingsIcon size={15} aria-hidden /> {t('Edit profile')}</Link>
              )}
            </div>
          )}
          <h1 className="mt-2 flex items-center gap-2 text-xl font-semibold leading-7 text-ink-950">
            <span className="truncate">{p.full_name}</span>
            {p.verified && <BadgeCheck size={18} className="shrink-0 text-accent-strong" aria-label={t('Verified institution email')} />}
            {p.is_private && <Lock size={15} className="shrink-0 text-ink-700" aria-label={t('Private account')} />}
          </h1>
          {p.can_view && p.bio && <p className="mt-1 whitespace-pre-wrap text-base leading-6 text-ink-900">{p.bio}</p>}
          {(p.work || p.town || p.joined) && (
            <p className="mt-2 flex flex-wrap gap-2">
              {p.work && <span className={chip}><Briefcase size={14} aria-hidden /> {p.work}</span>}
              {p.town && <span className={chip}><MapPin size={14} aria-hidden /> {p.town}</span>}
              {p.joined && <span className={chip}><CalendarDays size={14} aria-hidden /> {t('Joined')} {new Date(p.joined).toLocaleDateString(locale(), { month: 'short', year: 'numeric' })}</span>}
            </p>
          )}
          {p.links && p.links.length > 0 && (
            <ul className="mt-2 flex flex-wrap gap-2">
              {p.links.filter((l) => l.url.startsWith('https://')).map((l) => (
                <li key={l.url}><a href={l.url} target="_blank" rel="noopener noreferrer nofollow ugc" className="btn-glass h-11 gap-2 px-4 text-sm"><LinkIcon size={14} aria-hidden /> {t(l.label)}</a></li>
              ))}
            </ul>
          )}
          {!own && <div className="mt-4"><PersonActions id={p.id} relation={p.relation} sameCommunity={p.same_community} onChange={(relation) => setP({ ...p, relation })} /></div>}
          {own && (
            <div className="mt-4 flex gap-2">
              <AddStory label={t('Add to your story')} className="btn-glass h-11 flex-1 gap-2 text-sm"><Plus size={16} aria-hidden /> {t('Add story')}</AddStory>
              <button type="button" onClick={() => setComposing(true)} className="btn-glass h-11 flex-1 gap-2 text-sm"><PenLine size={16} aria-hidden /> {t('New post')}</button>
            </div>
          )}
        </div>
        {/* the ticket stub: a torn edge, then the numbers */}
        <div className="border-t-2 border-dashed border-ink-300/70 px-4 py-4">
          <dl className="grid auto-cols-fr grid-flow-col divide-x divide-ink-300/50 text-center">
            {stats.map(([k, v]) => (
              <div key={k}><dd className="font-mono text-lg font-medium tabular-nums text-ink-950">{num(v)}</dd><dt className="text-xs text-ink-700">{t(k)}</dt></div>
            ))}
          </dl>
          <p className="mt-2 text-center text-xs text-ink-700">{plural(p.followers, 'follower')}</p>
        </div>
      </div>
      </div>

      <div className="min-w-0 space-y-4">
      {!p.can_view ? (
        <EmptyState title={t('This account is private')}>{t('Follow')} {first} {t('or shake hands to see their posts.')}</EmptyState>
      ) : (
        <>
          {proof}
          {!own && helps.length > 0 && (
            <section>
              <h2 className={heading}>{t('Proof of Help')}</h2>
              <ol className="ml-2 space-y-4 border-l-2 border-dashed border-accent-strong/60 pl-4">
                {helps.map((h, i) => (
                  <li key={i} className="relative">
                    <span className="absolute -left-[22px] top-1.5 size-2.5 rounded-full bg-accent-strong" aria-hidden />
                    <p className="text-sm font-medium text-ink-950">{t(CATEGORIES[h.category]?.label ?? 'Help')}</p>
                    <p className="font-mono text-xs text-ink-700">{h.minutes} {t('min')}{h.done_at ? ` · ${new Date(h.done_at).toLocaleDateString(locale())}` : ''}</p>
                  </li>
                ))}
              </ol>
            </section>
          )}
          {photos.length > 0 && (
            <section>
              <h2 className={heading}>{t('Photos')}</h2>
              <ul className="flex gap-2 overflow-x-auto pb-1">
                {photos.map((path) => <li key={path} className="h-28 w-24 shrink-0 overflow-hidden rounded-xl bg-ink-100">{pics[path] && <img src={pics[path]} alt={t('Photo from a post')} loading="lazy" className="size-full object-cover" />}</li>)}
              </ul>
            </section>
          )}
          <section>
            <h2 className={heading}>{t('Posts')}</h2>
            <div className="space-y-4">
              {rows === null ? !error && <Spinner label={t('Loading posts')} rows={2} shape="post" /> : rows.length === 0 ? <EmptyState title={t('No posts yet')}>{own ? t('Share something with the button above.') : t('Nothing posted yet.')}</EmptyState> : rows.map((r) => <Windowed key={r.id}><ErrorBoundary part={r.id}><PostCard post={r} me={me} onGone={(x) => setRows((l) => (l ?? []).filter((y) => y.id !== x))} /></ErrorBoundary></Windowed>)}
              {more && rows && <button type="button" onClick={() => void load(rows[rows.length - 1].created_at)} className="btn-glass mx-auto h-11 px-4 text-sm">{t('Show more')}</button>}
            </div>
          </section>
        </>
      )}
      {footer}
      {error && <p role="alert" className="text-sm text-urgent">{error}</p>}
      </div>
      {editing && <ProfileEdit p={p} onClose={() => (setEditing(false), void who())} onSaved={(news) => (setEditing(false), setShare(news ?? null), void who())} />}
      {share && <SharePost share={share} onClose={() => setShare(null)} />}
      {composing && <Composer me={me} onClose={() => setComposing(false)} />}
    </div>
  )
}
