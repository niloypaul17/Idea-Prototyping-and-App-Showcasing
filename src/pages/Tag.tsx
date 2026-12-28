// Posts with one hashtag (/tag/:tag). Only posts I may see, the same rule as the feed.
import { ErrorBoundary } from '../components/ErrorBoundary'
import { Windowed } from '../components/Windowed'
import { useCallback, useEffect, useState } from 'react'
import { useParams } from 'react-router'
import { Hash } from 'lucide-react'
import { useSession } from '../hooks/useSession'
import { loadFeed, type FeedRow } from '../lib/feed'
import { errorText } from '../lib/supabase'
import { PostCard } from '../components/feed/PostCard'
import { EmptyState, LoadFailed, PageHeader, Spinner } from '../components/ui'
import { t } from '../lib/i18n'

export default function Tag() {
  const { tag = '' } = useParams()
  const { session } = useSession()
  const [rows, setRows] = useState<FeedRow[] | null>(null)
  const [error, setError] = useState('')
  const load = useCallback(() => {
    setRows(null)
    setError('')
    loadFeed('tag', null, undefined, undefined, tag).then(setRows, (e) => setError(errorText(e)))
  }, [tag])
  useEffect(load, [load])
  return (
    <div className="page space-y-4 px-4 pb-12 md:px-6">
      <div className="-mx-4 md:-mx-6">
        <PageHeader title={`#${tag}`} icon={Hash} back />
      </div>
      {error && <LoadFailed error={error} again={load} />}
      {rows === null ? !error && <Spinner label={t('Loading posts')} rows={2} shape="post" /> : rows.length === 0 ? <EmptyState title={t('No posts yet')}>{t('Nothing with this hashtag that you can see.')}</EmptyState> : <div className="pc-cols space-y-4">{rows.map((r) => <Windowed key={r.id}><ErrorBoundary part={r.id}><PostCard post={r} me={session?.user.id ?? ''} onGone={(x) => setRows((l) => (l ?? []).filter((y) => y.id !== x))} /></ErrorBoundary></Windowed>)}</div>}
    </div>
  )
}
