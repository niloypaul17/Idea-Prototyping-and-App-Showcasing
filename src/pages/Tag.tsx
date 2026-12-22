// Posts with one hashtag (/tag/:tag). Only posts I may see, the same rule as the feed.
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { ArrowLeft, Hash } from 'lucide-react'
import { useSession } from '../hooks/useSession'
import { extrasReady, loadFeed, type FeedRow } from '../lib/feed'
import { errorText } from '../lib/supabase'
import { PostCard } from '../components/feed/PostCard'
import { EmptyState, Notice, PageHeader, Spinner } from '../components/ui'
import { t } from '../lib/i18n'

export default function Tag() {
  const { tag = '' } = useParams()
  const { session } = useSession()
  const [rows, setRows] = useState<FeedRow[] | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    setRows(null)
    setError('')
    void extrasReady().then((ok) => {
      if (!ok) return (setError(t('Hashtag pages are not ready yet. Please try again later.')), setRows([]))
      loadFeed('tag', null, undefined, undefined, tag).then(setRows, (e) => (setError(errorText(e)), setRows([])))
    })
  }, [tag])
  return (
    <div className="page space-y-3 px-4 pb-10 pt-4">
      <Link to="/" className="inline-flex min-h-11 items-center gap-1.5 text-sm text-ink-700"><ArrowLeft size={16} aria-hidden /> {t('Home')}</Link>
      <div className="-mx-4">
        <PageHeader title={`#${tag}`} icon={Hash} />
      </div>
      {error && <Notice>{error}</Notice>}
      {rows === null ? <Spinner label={t('Loading posts')} rows={2} /> : rows.length === 0 && !error ? <EmptyState title={t('No posts yet')}>{t('Nothing with this hashtag that you can see.')}</EmptyState> : <div className="pc-cols space-y-3">{rows.map((r) => <PostCard key={r.id} post={r} me={session?.user.id ?? ''} onGone={(x) => setRows((l) => (l ?? []).filter((y) => y.id !== x))} />)}</div>}
    </div>
  )
}
