// Admin > Game uploads: games waiting for review. Open the page to play the browser version or look at the
// pictures, then Approve or Reject (with a short reason the creator can read).
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router'
import { supabase, errorText } from '../lib/supabase'
import { platformLabel } from '../lib/gameHub'
import { Button, Card, EmptyState, Notice, Spinner, inputClass } from './ui'
import { t } from '../lib/i18n'

type Row = {
  id: string; title: string; owner_name: string; platforms: string[]; scan_status: string; scan_note: string
  has_web: boolean; has_download: boolean; external_url: string | null; reports: number; reject_reason: string
}

export function GameReview() {
  const [rows, setRows] = useState<Row[] | null>(null)
  const [reason, setReason] = useState<Record<string, string>>({})
  const [error, setError] = useState('')
  const load = useCallback(async () => {
    const { data, error: e } = await supabase.rpc('admin_games_queue')
    if (e) setError(errorText(e))
    setRows((data ?? []) as Row[])
  }, [])
  useEffect(() => {
    void load()
  }, [load])

  async function decide(id: string, decision: 'approve' | 'reject') {
    setError('')
    const { error: e } = await supabase.rpc('admin_review_game', { p_id: id, p_decision: decision, p_reason: reason[id] ?? '' })
    if (e) setError(errorText(e))
    await load()
  }

  if (!rows) return <Spinner />
  return (
    <div className="space-y-3">
      {error && <Notice tone="caution">{error}</Notice>}
      {rows.length === 0 && <EmptyState title={t('Nothing to review')} />}
      {rows.map((r) => (
        <Card key={r.id} className="space-y-2 p-4">
          <p className="text-[15px] font-medium text-ink-950">{r.title}</p>
          <p className="text-sm text-ink-700">
            {t('by')} {r.owner_name} · {r.platforms.map(platformLabel).join(', ')}
            {r.has_web && t(' · browser')}{r.has_download && t(' · file')}{r.external_url && t(' · link')}
          </p>
          <p className="text-sm text-ink-700">
            {t('Scan:')} {r.scan_status === 'none' ? t('not scanned') : r.scan_status}{r.scan_note ? ` (${r.scan_note})` : ''}
            {r.reports > 0 && t(' · {reports} report(s): {reject_reason}', { reports: r.reports, reject_reason: r.reject_reason })}
          </p>
          {r.external_url && <p className="break-all text-xs text-ink-500">{r.external_url}</p>}
          <Link to={`/games/g/${r.id}`} className="text-sm underline">{t('Open the page (play it, check the pictures)')}</Link>
          <input className={inputClass} placeholder={t('Reason if you reject')} value={reason[r.id] ?? ''} onChange={(e) => setReason((x) => ({ ...x, [r.id]: e.target.value }))} />
          <div className="grid grid-cols-2 gap-2">
            <Button onClick={() => void decide(r.id, 'approve')}>{t('Approve')}</Button>
            <Button kind="danger" onClick={() => void decide(r.id, 'reject')}>{t('Reject')}</Button>
          </div>
        </Card>
      ))}
    </div>
  )
}
