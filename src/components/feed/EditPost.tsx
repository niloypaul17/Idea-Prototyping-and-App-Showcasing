// Change my own post: its words and who sees it. Photos and videos stay as they were checked.
import { useState } from 'react'
import { useSession } from '../../hooks/useSession'
import { editPost, type FeedRow } from '../../lib/feed'
import { t } from '../../lib/i18n'
import { errorText } from '../../lib/supabase'
import { Sheet } from '../Sheet'
import { Button } from '../ui'
import { AudiencePick, type Seen } from './AudiencePick'

export function EditPost({ row, onSaved, onClose }: { row: FeedRow; onSaved: (row: FeedRow) => void; onClose: () => void }) {
  const { circles } = useSession()
  const [text, setText] = useState(row.body)
  const [seen, setSeen] = useState<Seen>({ audience: row.audience, community: row.circle_id ?? circles[0]?.id ?? '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function save() {
    setBusy(true)
    setError('')
    try {
      onSaved(await editPost(row, text, seen.audience, seen.community || null))
      onClose()
    } catch (e) {
      setError(errorText(e))
      setBusy(false)
    }
  }
  return (
    <Sheet title={t('Edit post')} onClose={onClose}>
      <div className="space-y-4">
        <div>
          <textarea
            autoFocus
            aria-label={t('What is on your mind?')}
            value={text}
            maxLength={2000}
            onChange={(e) => setText(e.target.value)}
            rows={5}
            className="block w-full resize-none rounded-2xl border border-ink-300 bg-surface p-4 text-base leading-6 text-ink-950"
          />
          <p className="mt-1 flex justify-between gap-4 text-xs leading-5 text-ink-700">
            <span>{row.media.length > 0 && t('Photos and videos stay as they are.')}</span>
            <span className="shrink-0">{text.length}/2000</span>
          </p>
        </div>
        <AudiencePick value={seen} onChange={setSeen} />
        {error && <p role="alert" className="text-sm text-urgent">{error}</p>}
        <Button className="w-full" busy={busy} disabled={!text.trim() && row.media.length === 0} onClick={() => void save()}>{t('Save changes')}</Button>
      </div>
    </Sheet>
  )
}
