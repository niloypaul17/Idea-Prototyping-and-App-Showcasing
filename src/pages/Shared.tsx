// A shared link opened without an account: the one post (or request, event, job, room, game), only to look at. Photos open
// and videos play; everything else (like, comment, join, names, hashtags) asks to log in or sign up. Nothing else of the
// app loads here. What may be seen is decided by the Edge Function "shared".
import { useCallback, useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import { Link } from 'react-router'
import { MessageCircle, Share2, ThumbsUp } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { shownMedia, type FeedRow } from '../lib/feed'
import { filterCss, type Card, type PostEvent } from '../lib/extras'
import { timeAgo } from '../lib/format'
import { num, t } from '../lib/i18n'
import { keepLinks } from '../lib/mediaLinks'
import type { SharedLink } from '../lib/shared'
import { LangSwitch, ThemeButton } from '../components/LangSwitch'
import { LogoMark } from '../components/Logo'
import { EmptyState, LoadFailed, Spinner } from '../components/ui'
import { FullMedia } from '../components/feed/FullMedia'
import { Paper } from '../components/feed/Paper'
import { onPaper } from '../lib/papers'
import { MediaLook } from '../components/feed/MediaLook'
import { PairFace, PairNames } from '../components/feed/PairFace'
import { Linked, PostExtras } from '../components/feed/PostExtras'
import { SongBar } from '../components/feed/SongBar'
import { Veil } from '../components/feed/Veil'

type Thing = { event: PostEvent; card: Card; details: string }
type Item = FeedRow | Thing

export default function Shared({ link: { kind, id } }: { link: SharedLink }) {
  const [item, setItem] = useState<Item | null | undefined>(undefined)
  const [links, setLinks] = useState<Record<string, string>>({})
  const [failed, setFailed] = useState(false)
  const bar = useRef<HTMLDivElement>(null)
  const load = useCallback(() => {
    setFailed(false)
    void supabase.functions.invoke('shared', { body: { kind, id } }).then(({ data, error }) => {
      if (error || !data) return setFailed(true)
      keepLinks(data.links, data.hours) // the full screen view asks for them there
      setLinks(data.links)
      setItem(data.item)
    })
  }, [kind, id])
  useEffect(load, [load])

  /** something that needs an account: point at the two buttons */
  function ask() {
    bar.current?.querySelector('a')?.focus({ preventScroll: true })
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) bar.current?.animate([{ transform: 'none' }, { transform: 'translateY(-6px)' }, { transform: 'none' }], { duration: 260, easing: 'ease-in-out' })
  }
  const locked = (e: MouseEvent) => {
    if (!(e.target as Element).closest('a[href^="/"], button')) return
    e.preventDefault()
    e.stopPropagation()
    ask()
  }

  return (
    <div className="mx-auto flex h-dvh w-full max-w-[640px] flex-col gap-4 px-4 pb-[calc(12px+env(safe-area-inset-bottom))] pt-[calc(8px+env(safe-area-inset-top))]">
      <header className="flex h-12 shrink-0 items-center gap-2">
        <Link to="/welcome" className="flex min-h-11 min-w-0 flex-1 items-center gap-2 text-lg font-semibold tracking-tight text-ink-950"><LogoMark size={28} className="shrink-0 text-accent-strong" /> Haatmilao</Link>
        <LangSwitch />
        <ThemeButton />
      </header>
      {/* only the post scrolls: the two buttons stand under it, close to a short one, and never lie on a long one */}
      <main tabIndex={0} className="-mx-4 min-h-0 overflow-y-auto overscroll-contain px-4">
        <h1 className="sr-only">{t('Shared from Haatmilao')}</h1>
        {failed ? (
          <LoadFailed error={t('Could not load it.')} again={load} />
        ) : item === undefined ? (
          <Spinner label={t('Loading the post')} rows={1} shape="post" />
        ) : item === null ? (
          <EmptyState title={t('Log in to see this')}>{t('It is not for everyone, or it is not there any more.')}</EmptyState>
        ) : 'event' in item ? (
          <article className="glass-strong rounded-2xl px-4 pb-4 pt-2">
            <div onClickCapture={locked}><PostExtras post="" extras={{ event: item.event }} social={{ mentions: [], going: 0, im_going: false, card: item.card }} me="" /></div>
            {item.details && <p className="mt-4 whitespace-pre-wrap break-words text-base leading-6 text-ink-950">{item.details}</p>}
          </article>
        ) : (
          <Post row={item} links={links} locked={locked} ask={ask} />
        )}
      </main>
      <div ref={bar} className="glass-strong shrink-0 rounded-2xl p-4">
        <p className="mb-2 text-center text-sm leading-5 text-ink-900">{t('Log in or sign up to like, comment and see more.')}</p>
        <div className="grid grid-cols-2 gap-2">
          <Link to="/login" className="btn-glass h-12 px-4 text-base">{t('Log in')}</Link>
          <Link to="/login?mode=signup" className="btn-primary h-12 px-4 text-base">{t('Sign up')}</Link>
        </div>
      </div>
    </div>
  )
}

function Post({ row, links, locked, ask }: { row: FeedRow; links: Record<string, string>; locked: (e: MouseEvent) => void; ask: () => void }) {
  const [full, setFull] = useState(-1) // which photo or video is open over the whole screen
  const x = row.extras
  const paper = onPaper(x?.paper, row.body, row.media) ? x!.paper! : ''
  const likes = Object.values(row.reactions).reduce((a, b) => a + b, 0)
  const action = (icon: ReactNode, name: string) => (
    <button type="button" onClick={ask} className="flex h-11 min-w-0 items-center justify-center gap-2 rounded-xl text-sm font-medium text-ink-700 hover:bg-ink-100">{icon} <span className="truncate">{name}</span></button>
  )
  return (
    <article className="glass-strong rounded-2xl p-4" aria-label={t('Post by {author_name}', { author_name: row.author_name })}>
      <div className="flex items-start gap-2" onClickCapture={locked}>
        <PairFace author={{ name: row.author_name, photo: row.author_avatar }} tagged={row.social?.mentions} size={40} />
        <div className="min-w-0 flex-1">
          <p className="line-clamp-2 text-sm font-semibold leading-5 text-ink-950"><PairNames author={row.author_name} tagged={row.social?.mentions} /></p>
          <p className="text-xs text-ink-700">{timeAgo(row.created_at)}{x?.edited && ` · ${t('Edited')}`}</p>
        </div>
      </div>
      <Veil on={Boolean(x?.blur)}>
        <div onClickCapture={locked}>
          {paper && <div className="mt-2"><Paper id={paper} photo={links[row.media[0]?.low ?? row.media[0]?.path]} letters={row.body.length}><Linked text={row.body} /></Paper></div>}
          {row.body && !paper && <p className="mt-2 whitespace-pre-wrap break-words text-base leading-6 text-ink-950"><Linked text={row.body} /></p>}
          <PostExtras post={row.id} extras={x} social={row.social} me="" />
        </div>
        {row.media.length > 0 && !paper && <div className="mt-2"><MediaLook media={shownMedia(row, links)} look={x?.look} filter={filterCss(x?.filter)} onOpen={setFull} /></div>}
      </Veil>
      {full >= 0 && <FullMedia media={row.media} start={full} places={x?.places} dress={x?.dress} filter={filterCss(x?.filter)} onClose={() => setFull(-1)} />}
      {x?.song && <SongBar id={row.id} song={x.song} />}
      <div className="mt-2 grid grid-cols-3 gap-2 border-t border-ink-300/50 pt-2">
        {action(<ThumbsUp size={19} aria-hidden />, likes ? `${t('Like')} · ${num(likes)}` : t('Like'))}
        {action(<MessageCircle size={18} aria-hidden />, row.comment_count ? `${t('Comment')} · ${num(row.comment_count)}` : t('Comment'))}
        {action(<Share2 size={18} aria-hidden />, t('Share'))}
      </div>
    </article>
  )
}
