// A profile, laid out like a social page: cover, photo, name, counts, buttons, then tabs (Posts, About, Photos).
// Private accounts show only the header to people who are not handshakes or approved followers.
import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { BadgeCheck, Lock, Settings as SettingsIcon } from 'lucide-react'
import { Avatar, EmptyState, Spinner } from './ui'
import { PersonActions } from './PersonActions'
import { PostCard } from './feed/PostCard'
import { loadFeed, signedUrls, type FeedRow } from '../lib/feed'
import { getProfile, type ProfileView } from '../lib/people'
import { errorText } from '../lib/supabase'

type Tab = 'posts' | 'about' | 'photos'

export function ProfileBody({ id, me, about }: { id: string; me: string; about?: ReactNode }) {
  const [p, setP] = useState<ProfileView | null | undefined>(undefined)
  const [tab, setTab] = useState<Tab>('posts')
  const [rows, setRows] = useState<FeedRow[] | null>(null)
  const [more, setMore] = useState(false)
  const [error, setError] = useState('')
  const [pics, setPics] = useState<Record<string, string>>({})
  const own = id === me

  useEffect(() => {
    getProfile(id).then(setP, () => setP(null))
  }, [id])

  const load = useCallback(async (before?: string) => {
    try {
      const page = await loadFeed('author', null, before, id)
      setRows((r) => (before ? [...(r ?? []), ...page] : page))
      setMore(page.length === 10)
    } catch (e) {
      setError(errorText(e))
      setRows([])
    }
  }, [id])
  useEffect(() => {
    if (p?.can_view) void load()
  }, [p?.can_view, load])

  const photos = (rows ?? []).flatMap((r) => r.media.filter((m) => m.kind === 'photo').map((m) => m.path))
  useEffect(() => {
    if (tab === 'photos' && photos.length) void signedUrls(photos).then(setPics)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, rows])

  if (p === undefined) return <Spinner label="Loading the profile" rows={2} />
  if (p === null) return <EmptyState title="Person not found">They may have left, or you may not be able to see them.</EmptyState>

  const tabs: [Tab, string][] = [['posts', 'Posts'], ['about', 'About'], ['photos', 'Photos']]
  return (
    <div>
      <div className="glass-strong overflow-hidden rounded-2xl">
        <div className="h-24 bg-gradient-to-br from-accent-tint to-ink-100 md:h-32" aria-hidden />
        <div className="px-4 pb-4">
          <div className="-mt-10 flex items-end justify-between gap-3">
            <span className="rounded-full border-4 border-surface"><Avatar name={p.full_name} photo={p.avatar} size={80} /></span>
            {own && (
              <Link to="/settings" aria-label="Edit profile in Settings" className="btn-glass h-10 gap-1.5 px-3 text-sm"><SettingsIcon size={16} aria-hidden /> Edit profile</Link>
            )}
          </div>
          <h1 className="mt-2 flex items-center gap-1.5 text-[22px] font-semibold leading-7 text-ink-950">
            <span className="truncate">{p.full_name}</span>
            {p.verified && <BadgeCheck size={18} className="shrink-0 text-accent-strong" aria-label="Verified institution email" />}
            {p.is_private && <Lock size={15} className="shrink-0 text-ink-700" aria-label="Private account" />}
          </h1>
          {p.can_view && p.bio && <p className="mt-1 text-[15px] leading-6 text-ink-900">{p.bio}</p>}
          <p className="mt-2 flex gap-5 text-sm text-ink-700">
            <span><b className="tabular-nums text-ink-950">{p.posts}</b> posts</span>
            <span><b className="tabular-nums text-ink-950">{p.handshakes}</b> handshakes</span>
            <span><b className="tabular-nums text-ink-950">{p.followers}</b> followers</span>
          </p>
          {!own && <div className="mt-3"><PersonActions id={p.id} relation={p.relation} sameCommunity={p.same_community} onChange={(relation) => setP({ ...p, relation })} /></div>}
        </div>
        <div role="tablist" aria-label="Profile" className="grid grid-cols-3 border-t border-ink-300/50">
          {tabs.map(([t, label]) => (
            <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={`h-12 text-[15px] font-medium ${tab === t ? 'border-b-2 border-accent-strong text-accent-strong' : 'text-ink-700'}`}>{label}</button>
          ))}
        </div>
      </div>

      <div className="mt-4 space-y-3">
        {!p.can_view ? (
          <EmptyState title="This account is private">Follow {p.full_name.split(' ')[0]} or shake hands to see their posts.</EmptyState>
        ) : tab === 'posts' ? (
          rows === null ? <Spinner label="Loading posts" rows={2} /> : rows.length === 0 ? <EmptyState title="No posts yet">{own ? 'Share something from Home.' : 'Nothing posted yet.'}</EmptyState> : (
            <>
              {rows.map((r) => <PostCard key={r.id} post={r} me={me} onGone={(x) => setRows((l) => (l ?? []).filter((y) => y.id !== x))} />)}
              {more && <button type="button" onClick={() => void load(rows[rows.length - 1].created_at)} className="btn-glass mx-auto h-11 px-5 text-sm">Show more</button>}
            </>
          )
        ) : tab === 'photos' ? (
          photos.length === 0 ? <EmptyState title="No photos yet" /> : (
            <ul className="grid grid-cols-3 gap-1.5">
              {photos.map((path) => <li key={path} className="aspect-square overflow-hidden rounded-[10px] bg-ink-100">{pics[path] && <img src={pics[path]} alt="Photo from a post" loading="lazy" className="size-full object-cover" />}</li>)}
            </ul>
          )
        ) : (
          about ?? <p className="px-1 text-sm text-ink-700">{p.bio || 'Nothing here yet.'}</p>
        )}
        {error && <p role="alert" className="text-sm text-urgent">{error}</p>}
      </div>
    </div>
  )
}
