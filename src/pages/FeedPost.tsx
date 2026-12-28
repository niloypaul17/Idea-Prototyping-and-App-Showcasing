// One post on its own page (/feed/:id): where a "new comment" notification lands.
import { useCallback, useEffect, useState } from 'react'
import { useParams } from 'react-router'
import { useSession } from '../hooks/useSession'
import { loadOne, type FeedRow } from '../lib/feed'
import { badId, errorText } from '../lib/supabase'
import { PostCard } from '../components/feed/PostCard'
import { BackButton, EmptyState, LoadFailed, Spinner } from '../components/ui'
import { t } from '../lib/i18n'

export default function FeedPost() {
  const { id = '' } = useParams()
  const { session } = useSession()
  const [row, setRow] = useState<FeedRow | null | undefined>(undefined)
  const [error, setError] = useState('')
  const load = useCallback(() => {
    setError('')
    loadOne(id).then(setRow, (e) => (badId(e) ? setRow(null) : setError(errorText(e))))
  }, [id])
  useEffect(load, [load])
  return (
    <div className="page px-4 pb-12 pt-4">
      <BackButton />
      {error && <LoadFailed error={error} again={load} />}
      {row === undefined ? !error && <Spinner label={t('Loading the post')} rows={1} shape="post" /> : row === null ? <EmptyState title={t('Post not found')}>{t('It may have been deleted, or you may not be able to see it.')}</EmptyState> : <PostCard post={row} me={session?.user.id ?? ''} onGone={() => setRow(null)} open />}
    </div>
  )
}
