// One post on its own page (/feed/:id): where a "new comment" notification lands.
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { ArrowLeft } from 'lucide-react'
import { useSession } from '../hooks/useSession'
import { loadOne, type FeedRow } from '../lib/feed'
import { PostCard } from '../components/feed/PostCard'
import { EmptyState, Spinner } from '../components/ui'
import { t } from '../lib/i18n'

export default function FeedPost() {
  const { id = '' } = useParams()
  const { session } = useSession()
  const [row, setRow] = useState<FeedRow | null | undefined>(undefined)
  useEffect(() => {
    loadOne(id).then(setRow, () => setRow(null))
  }, [id])
  return (
    <div className="page px-4 pb-10 pt-4">
      <Link to="/" className="inline-flex min-h-11 items-center gap-1.5 text-sm text-ink-700"><ArrowLeft size={16} aria-hidden /> {t('Home')}</Link>
      {row === undefined ? <Spinner label={t('Loading the post')} rows={1} /> : row === null ? <EmptyState title={t('Post not found')}>{t('It may have been deleted, or you may not be able to see it.')}</EmptyState> : <PostCard post={row} me={session?.user.id ?? ''} onGone={() => setRow(null)} open />}
    </div>
  )
}
