// "Share it?": puts something from the app into a post or a story, with a button people can use (I can help, Join, Apply...).
// A page that was just made opens this by itself (navigate(..., { state: { share: 'new' } })); the same button stays there.
// Nothing is posted until the person presses Post in the normal post box.
import { Suspense, lazy, useEffect, useState, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { BookImage, SquarePen } from 'lucide-react'
import type { PostEvent } from '../lib/extras'
import { shareCard, type CardWords } from '../lib/shareCard'
import { errorText } from '../lib/supabase'
import { useSession } from '../hooks/useSession'
import { t } from '../lib/i18n'
import { Composer } from './feed/Composer'
import { Sheet } from './Sheet'
import { Button } from './ui'

const StoryEditor = lazy(() => import('./feed/StoryEditor').then((m) => ({ default: m.StoryEditor })))

export type ShareItem = {
  event?: PostEvent & { kind: 'tour' | 'game' | 'help' | 'job' | 'to_let' | 'tuition' }
  title: string
  words: string // what the post box starts with
  under?: string[] // small lines on the story's picture
  photo?: string // the address of a picture for the card: the cover of a game
  picture?: (kind: 'post' | 'story') => Promise<File> // its own photo; without one a card is drawn for the story
}

/** `children`: what the button looks like. `auto`: also opens by itself on a page that was just made. */
export function ShareAfter({ item, auto, className = '', children }: { item: ShareItem; auto?: 'new' | 'trip'; className?: string; children?: ReactNode }) {
  const { session } = useSession()
  const here = useLocation()
  const navigate = useNavigate()
  const fresh = Boolean(auto && (here.state as { share?: string } | null)?.share === auto)
  const [asking, setAsking] = useState(false)
  const [open, setOpen] = useState<{ kind: 'post' | 'story'; files: File[]; card?: CardWords } | null>(null)
  const [busy, setBusy] = useState<'' | 'post' | 'story'>('')
  const [error, setError] = useState('')
  useEffect(() => {
    if (!fresh) return
    setAsking(true)
    void navigate(`${here.pathname}${here.search}${here.hash}`, { replace: true, state: null }) // not again after a reload or on the way back
  }, [fresh, here, navigate])

  async function choose(kind: 'post' | 'story') {
    setBusy(kind)
    setError('')
    try {
      const card = !item.picture && kind === 'story' && item.event ? { kind: item.event.kind, title: item.title, under: item.under ?? [], photo: item.photo } : undefined
      const file = item.picture ? await item.picture(kind) : card ? await shareCard(card) : null
      setOpen({ kind, files: file ? [file] : [], card })
      setAsking(false)
    } catch (e) {
      setError(errorText(e))
    }
    setBusy('')
  }
  const me = session?.user.id ?? ''
  return (
    <>
      {children && <button type="button" className={className} onClick={() => setAsking(true)}>{children}</button>}
      {asking && (
        <Sheet title={t('Share it?')} subtitle={item.title} onClose={() => setAsking(false)}>
          <div className="grid grid-cols-2 gap-2">
            <Button busy={busy === 'post'} disabled={Boolean(busy)} onClick={() => void choose('post')}>{busy !== 'post' && <SquarePen size={18} aria-hidden />} {t('Post')}</Button>
            <Button kind="secondary" busy={busy === 'story'} disabled={Boolean(busy)} onClick={() => void choose('story')}>{busy !== 'story' && <BookImage size={18} aria-hidden />} {t('Story')}</Button>
          </div>
          {error && <p role="alert" className="mt-2 text-sm text-urgent">{error}</p>}
          <p className="mt-4 text-sm leading-5 text-ink-700">{t('You can change the words and choose who sees it before it goes up.')}</p>
          <Button kind="quiet" className="mt-1 w-full" onClick={() => setAsking(false)}>{t('Not now')}</Button>
        </Sheet>
      )}
      {open?.kind === 'post' && <Composer me={me} start={item.words} photos={open.files} event={item.event} onClose={() => setOpen(null)} />}
      {open?.kind === 'story' && (
        <Suspense fallback={null}>
          <StoryEditor files={open.files} me={me} event={item.event} card={open.card} onClose={() => setOpen(null)} />
        </Suspense>
      )}
    </>
  )
}
