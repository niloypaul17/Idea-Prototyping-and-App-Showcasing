// One post in the feed: author, words, photos/video, reactions and comments. The author also sees where the
// AI check stands ("checking", "not allowed" with the reason) and can delete the post.
import { useCallback, useEffect, useRef, useState } from 'react'
import { BadgeCheck, ChevronDown, MessageCircle, MoreHorizontal, Pencil, RotateCw, Share2, ThumbsUp, Trash2 } from 'lucide-react'
import { AUDIENCES, REACTIONS, lookAgain, newest, playList, react, removePost, shownMedia, type FeedRow, type ReactionKind } from '../../lib/feed'
import { remember } from '../../lib/posting'
import { sharePost } from '../../lib/postActions'
import { signedUrls } from '../../lib/mediaLinks'
import { timeAgo } from '../../lib/format'
import { errorText } from '../../lib/supabase'
import { MediaLook } from './MediaLook'
import { PairFace, PairNames } from './PairFace'
import { SongBar } from './SongBar'
import { ReportButton } from '../ReportSheet'
import { Comments } from './Comments'
import { EditPost } from './EditPost'
import { Linked, PostExtras } from './PostExtras'
import { ReactionBar, ReactionBurst } from './ReactionBar'
import { ReactionFace } from './ReactionFace'
import { filterCss } from '../../lib/extras'
import { num, t } from '../../lib/i18n'
import { FullMedia } from './FullMedia'
import { Paper } from './Paper'
import { PostTools } from './PostTools'
import { onPaper } from '../../lib/papers'
import { Veil } from './Veil'

export function PostCard({ post, me, onGone, open = false }: { post: FeedRow; me: string; onGone: (id: string) => void; open?: boolean }) {
  const [row, setRow] = useState(() => newest(post))
  const [urls, setUrls] = useState<Record<string, string>>({})
  const [picker, setPicker] = useState<'' | 'open' | 'held'>('') // the reactions; held: a finger is still down on Like
  const [pop, setPop] = useState<ReactionKind | null>(null)
  const [comments, setComments] = useState(open)
  const [full, setFull] = useState(-1) // which photo or video is open over the whole screen
  const [menu, setMenu] = useState(false)
  const closeMenu = useCallback(() => setMenu(false), [])
  const [editing, setEditing] = useState(false)
  const [whole, setWhole] = useState(false) // all of a long text
  const [error, setError] = useState('')
  const [rechecking, setRechecking] = useState(false)
  const [copied, setCopied] = useState(false)
  const share = () => void sharePost(row.id).then((how) => how === 'copied' && setCopied(true))
  // holding Like opens the reactions (ReactionBar follows the finger from there)
  const like = useRef<HTMLButtonElement>(null)
  const press = useRef({ timer: 0, x: 0, y: 0, held: false })
  const under = picker !== '' && (like.current?.getBoundingClientRect().top ?? 999) < 190 // no room above the button
  useEffect(() => {
    const el = like.current
    if (!el) return
    // the finger that slides over the reactions must not scroll or pull the page
    const still = (e: TouchEvent) => press.current.held && (e.preventDefault(), e.stopPropagation())
    el.addEventListener('touchmove', still, { passive: false })
    return () => {
      el.removeEventListener('touchmove', still)
      window.clearTimeout(press.current.timer)
    }
  }, [row.status])
  const mine = row.author_id === me
  const paper = onPaper(row.extras?.paper, row.body, row.media) ? row.extras!.paper! : ''
  const long = row.body.length > 600 || row.body.split('\n').length > 12
  const audience = AUDIENCES.find((a) => a.id === row.audience)

  useEffect(() => {
    let live = true
    if (row.media.length) void signedUrls(row.media.flatMap((m) => (m.kind === 'video' ? [...(m.low ? [m.low] : []), ...playList(m).map((x) => x.p)] : [m.low ?? m.path]))).then((u) => live && setUrls(u))
    return () => {
      live = false
    }
  }, [row.media])

  async function pick(kind: ReactionKind | null) {
    setPicker('')
    setPop(kind === row.my_reaction ? null : kind) // animate only a reaction just given, not ones already there
    setError('')
    const before = row
    const counts = { ...row.reactions }
    if (row.my_reaction) counts[row.my_reaction] = Math.max(0, (counts[row.my_reaction] ?? 1) - 1)
    const next = kind === row.my_reaction ? null : kind
    if (next) counts[next] = (counts[next] ?? 0) + 1
    setRow({ ...row, reactions: counts, my_reaction: next })
    try {
      await react(row.id, kind)
    } catch (e) {
      setRow(before)
      setError(errorText(e))
    }
  }
  async function del() {
    if (!window.confirm(t('Delete this post?'))) return
    try {
      await removePost(row.id)
      onGone(row.id)
    } catch (e) {
      setError(errorText(e))
    }
  }
  async function recheck() {
    setRechecking(true)
    setError('')
    remember(me, row.id, 'check') // the app may be closed before the answer comes
    const next = await lookAgain(row.id)
    setRechecking(false)
    if (next && next.status !== 'pending') (remember(me, row.id), setRow(next))
    else setError(t('Still checking. Try again in a minute.'))
  }

  const mineKind = (row.my_reaction ?? null) as ReactionKind | null
  const total = Object.values(row.reactions).reduce((a, b) => a + b, 0)
  const mineReaction = REACTIONS.find((r) => r.kind === row.my_reaction)
  const topKinds = REACTIONS.filter((r) => (row.reactions[r.kind] ?? 0) > 0).sort((a, b) => (row.reactions[b.kind] ?? 0) - (row.reactions[a.kind] ?? 0)).slice(0, 3)

  return (
    <article className="glass-strong rounded-2xl p-4" aria-label={t('Post by {author_name}', { author_name: row.author_name })}>
      <header className="flex items-start gap-2">
        <PairFace author={{ name: row.author_name, photo: row.author_avatar }} tagged={row.social?.mentions} size={40} />
        <div className="min-w-0 flex-1">
          <p className="line-clamp-2 text-sm font-semibold leading-5 text-ink-950"><PairNames author={row.author_name} tagged={row.social?.mentions} /></p>
          <p className="flex flex-wrap items-center gap-x-2 text-xs text-ink-700">
            {timeAgo(row.created_at)}{row.extras?.edited && ` · ${t('Edited')}`}
            {audience && (
              <>
                <span aria-hidden>·</span>
                <audience.icon size={12} aria-hidden /> <span>{t(audience.label)}</span>
              </>
            )}
            {row.extras?.checked && !row.extras.blur && (
              <>
                <span aria-hidden>·</span>
                <span className="flex items-center gap-1 text-accent-strong">
                  <BadgeCheck size={12} aria-hidden /> {t('AI checked')}
                </span>
              </>
            )}
          </p>
        </div>
        <div className="relative">
          <button type="button" aria-label={t('More for this post')} aria-expanded={menu} onClick={() => setMenu((m) => !m)} className="grid size-11 place-items-center rounded-xl text-ink-700 hover:bg-ink-100">
            <MoreHorizontal size={20} aria-hidden />
          </button>
          {menu && (
            <div ref={(el) => el?.scrollIntoView({ block: 'nearest' })} className="pop scroll-mb-24 absolute right-0 top-full z-10 mt-1 w-56 rounded-xl border border-ink-300/60 bg-paper p-1 shadow-lg">
              <PostTools menu row={row} me={me} onDone={closeMenu} />
              {mine ? (
                <>
                {row.status === 'published' && (
                  <button type="button" onClick={() => (setMenu(false), setEditing(true))} className="flex min-h-11 w-full items-center gap-2 rounded-xl px-4 text-left text-sm text-ink-950">
                    <Pencil size={16} aria-hidden /> {t('Edit post')}
                  </button>
                )}
                <button type="button" onClick={() => void del()} className="flex min-h-11 w-full items-center gap-2 rounded-xl px-4 text-left text-sm text-urgent">
                  <Trash2 size={16} aria-hidden /> {t('Delete post')}
                </button>
                </>
              ) : (
                <div className="px-1 py-1">
                  <ReportButton kind="feed_post" target={row.id} targetUser={row.author_id} targetName={row.author_name} look="text" className="min-h-11 w-full justify-start px-2" />
                </div>
              )}
            </div>
          )}
        </div>
      </header>

      {mine && row.status !== 'published' && (
        <div role="status" className="mt-2 rounded-xl border border-ink-300 bg-surface/70 px-4 py-2 text-sm text-ink-900">
          {row.status === 'pending' && (
            <span className="flex items-center justify-between gap-2">
              <span>{t('Haatmilao AI is checking this post. Only you can see it until it is checked.')}</span>
              <button type="button" onClick={() => void recheck()} disabled={rechecking} aria-label={t('Check again')} className="grid size-11 shrink-0 place-items-center rounded-xl hover:bg-ink-100">
                <RotateCw size={16} className={rechecking ? 'animate-spin' : ''} aria-hidden />
              </button>
            </span>
          )}
          {row.status === 'rejected' && <span className="text-urgent">{t('Not shown.')} {row.reject_reason}</span>}
          {row.status === 'hidden' && <span>{t('Hidden after reports. An admin will look at it.')}</span>}
        </div>
      )}

      {mine && row.extras?.blur && <p className="mt-2 rounded-xl border border-ink-300 bg-surface/70 px-4 py-2 text-sm text-ink-900">{t('Others see this blurred until they tap it, because it may show nudity.')}</p>}

      <Veil on={!mine && Boolean(row.extras?.blur)}>
      {paper && <div className="mt-2"><Paper id={paper} photo={urls[row.media[0]?.low ?? row.media[0]?.path]} letters={row.body.length}><Linked text={row.body} /></Paper></div>}
      {row.body && !paper && (
        <>
          <p className={`mt-2 whitespace-pre-wrap break-words text-base leading-6 text-ink-950 ${long && !whole ? 'line-clamp-[10]' : ''}`}>
            <Linked text={long && !whole ? row.body.slice(0, 1200) : row.body} />
          </p>
          {long && <button type="button" aria-expanded={whole} onClick={() => setWhole(!whole)} className="min-h-11 text-sm font-medium text-accent-strong">{whole ? t('Show less') : t('Show more')}</button>}
        </>
      )}

      <PostExtras post={row.id} extras={row.extras} social={row.social} me={me} />

      {full >= 0 && <FullMedia row={row} me={me} media={row.media} start={full} places={row.extras?.places} dress={row.extras?.dress} filter={filterCss(row.extras?.filter)} onClose={() => setFull(-1)} />}
      {row.media.length > 0 && !paper && (
        <div className="mt-2">
          <MediaLook media={shownMedia(row, urls)} look={row.extras?.look} filter={filterCss(row.extras?.filter)} onOpen={setFull} />
        </div>
      )}
      </Veil>
      {row.extras?.song && <SongBar id={row.id} song={row.extras.song} />}

      {row.status === 'published' && (
        <>
          {(total > 0 || row.comment_count > 0) && (
            <p className="mt-2 flex items-center justify-between text-sm text-ink-700">
              <span className="flex items-center gap-2">
                <span className="flex -space-x-1">{topKinds.map((r) => <ReactionFace key={r.kind} kind={r.kind} size={20} label={t(r.label)} />)}</span>
                {total > 0 && <span className="text-sm">{num(total)}</span>}
              </span>
              {row.comment_count > 0 && <button type="button" onClick={() => setComments(true)} className="min-h-11 text-sm hover:underline">{row.comment_count === 1 ? t('1 comment') : t('{n} comments', { n: row.comment_count })}</button>}
            </p>
          )}
          <div className="relative mt-2 grid grid-cols-3 gap-2 border-t border-ink-300/50 pt-2">
            <div className="relative flex" data-reacts>
              <button
                ref={like}
                type="button"
                aria-pressed={Boolean(row.my_reaction)}
                onClick={(e) => {
                  // letting go after a hold also counts as a click: it must not give a Like
                  if (press.current.held && e.detail) return
                  void pick(mineKind ?? 'like')
                }}
                onContextMenu={(e) => (e.preventDefault(), setPicker((p) => p || 'open'))}
                onPointerDown={(e) => {
                  window.clearTimeout(press.current.timer)
                  if (e.button) return
                  const timer = window.setTimeout(() => {
                    press.current.held = true
                    navigator.vibrate?.(12)
                    setPicker('held')
                  }, 320)
                  press.current = { timer, x: e.clientX, y: e.clientY, held: false }
                }}
                onPointerMove={(e) => Math.hypot(e.clientX - press.current.x, e.clientY - press.current.y) > 10 && window.clearTimeout(press.current.timer)}
                onPointerUp={() => window.clearTimeout(press.current.timer)}
                onPointerCancel={() => window.clearTimeout(press.current.timer)}
                onPointerLeave={() => window.clearTimeout(press.current.timer)}
                style={{ WebkitTouchCallout: 'none' }}
                className={`flex h-11 min-w-0 flex-1 select-none items-center justify-center gap-2 rounded-xl text-sm font-medium hover:bg-ink-100 min-[400px]:pl-2 ${row.my_reaction ? 'text-accent-strong' : 'text-ink-700'}`}
              >
                <span key={pop} className={`like-icon ${pop ? 'rx-play' : ''}`} aria-hidden>
                  {mineReaction ? <ReactionFace kind={mineReaction.kind} size={22} /> : <ThumbsUp size={19} />}
                  {pop && <ReactionBurst kind={pop} />}
                </span>
                <span className="truncate">{t(mineReaction?.label ?? 'Like')}</span>
              </button>
              <button type="button" aria-label={t('Choose a reaction')} aria-expanded={picker !== ''} onClick={() => setPicker((p) => (p ? '' : 'open'))} className="grid h-11 w-6 shrink-0 place-items-center rounded-lg text-ink-500 min-[400px]:w-8 hover:bg-ink-100">
                <ChevronDown size={14} aria-hidden />
              </button>
              {picker && <ReactionBar mine={row.my_reaction} held={picker === 'held'} onPick={(k) => void pick(k)} onClose={() => setPicker('')} className={`pop rx-over ${under ? 'is-under' : ''}`} />}
            </div>
            <button type="button" aria-expanded={comments} onClick={() => setComments((c) => !c)} className="flex h-11 items-center justify-center gap-2 rounded-xl text-sm font-medium text-ink-700 hover:bg-ink-100">
              <MessageCircle size={18} aria-hidden /> {t('Comment')}
            </button>
            {row.audience !== 'private' && (
              <button type="button" onClick={share} className="flex h-11 items-center justify-center gap-2 rounded-xl text-sm font-medium text-ink-700 hover:bg-ink-100">
                <Share2 size={18} aria-hidden /> {copied ? t('Link copied') : t('Share')}
              </button>
            )}
          </div>
          {comments && <Comments postId={row.id} postAuthor={row.author_id} me={me} onCount={(n) => setRow((r) => (r.comment_count === n ? r : { ...r, comment_count: n }))} />}
        </>
      )}
      {editing && <EditPost row={row} urls={urls} onSaved={(next) => (setRow(next), next.status === 'pending' && void recheck())} onClose={() => setEditing(false)} />}
      {error && <p role="alert" className="mt-2 text-sm text-urgent">{error}</p>}
    </article>
  )
}
