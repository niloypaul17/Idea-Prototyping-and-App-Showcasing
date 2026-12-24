// One post on its own page (/feed/:id): where a "new comment" notification lands.
import { useEffect, useState } from 'react'
import { useParams } from 'react-router'
import { useSession } from '../hooks/useSession'
import { loadOne, type FeedRow } from '../lib/feed'
import { PostCard } from '../components/feed/PostCard'
import { BackButton, EmptyState, Spinner } from '../components/ui'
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
      <BackButton />
      {row === undefined ? <Spinner label={t('Loading the post')} rows={1} shape="post" /> : row === null ? <EmptyState title={t('Post not found')}>{t('It may have been deleted, or you may not be able to see it.')}</EmptyState> : <PostCard post={row} me={session?.user.id ?? ''} onGone={() => setRow(null)} open />}
    </div>
  )
}
