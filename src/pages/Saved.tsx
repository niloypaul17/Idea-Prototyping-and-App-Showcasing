// The posts I saved (/saved), the one saved last first. Only I see this list; what is deleted or no longer for me is not in it.
import { useCallback, useEffect, useState } from 'react'
import { Bookmark } from 'lucide-react'
import { ErrorBoundary } from '../components/ErrorBoundary'
import { Windowed } from '../components/Windowed'
import { PostCard } from '../components/feed/PostCard'
import { EmptyState, LoadFailed, PageHeader, Spinner } from '../components/ui'
import { useSession } from '../hooks/useSession'
import { loadSaved } from '../lib/postActions'
import { errorText } from '../lib/supabase'
import { t } from '../lib/i18n'

export default function Saved() {
  const { session } = useSession()
  const me = session?.user.id ?? ''
  const [rows, setRows] = useState<Awaited<ReturnType<typeof loadSaved>> | null>(null)
  const [more, setMore] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const load = useCallback(async (before?: string) => {
    setBusy(true)
    setError('')
    try {
      const page = await loadSaved(before)
      setRows((l) => (before ? [...(l ?? []), ...page] : page))
      setMore(page.length === 10)
    } catch (e) {
      setError(errorText(e))
    }
    setBusy(false)
  }, [])
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => void load(), [load])
  return (
    <div className="page space-y-4 px-4 pb-12 md:px-6">
      <div className="-mx-4 md:-mx-6">
        <PageHeader title={t('Saved posts')} icon={Bookmark} back />
      </div>
      {error && <LoadFailed error={error} again={() => void load(rows?.at(-1)?.saved_at)} />}
      {rows === null ? (
        !error && <Spinner label={t('Loading posts')} rows={2} shape="post" />
      ) : rows.length === 0 ? (
        <EmptyState title={t('Nothing saved yet')}>{t('Open the ⋯ menu of a post, or a photo or video over the whole screen, and tap Save. Only you see this list.')}</EmptyState>
      ) : (
        rows.map(({ post }) => <Windowed key={post.id}><ErrorBoundary part={post.id}><PostCard post={post} me={me} onGone={(id) => setRows((l) => (l ?? []).filter((x) => x.post.id !== id))} /></ErrorBoundary></Windowed>)
      )}
      {more && <div className="text-center"><button type="button" disabled={busy} onClick={() => void load(rows?.at(-1)?.saved_at)} className="btn-glass h-11 px-4 text-sm">{busy ? t('Loading…') : t('Show more')}</button></div>}
    </div>
  )
}
