// Admin > Game uploads: games waiting for review. Open the page to play the browser version or look at the
// pictures, then Approve or Reject (with a short reason the creator can read). An update of a live game shows what
// changes, old and new; the live page stays as it is until it is approved.
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router'
import { supabase, errorText } from '../lib/supabase'
import { changesOf, platformLabel, type GameDraft, type HubGame } from '../lib/gameHub'
import { Button, Card, EmptyState, Notice, Spinner, inputClass } from './ui'
import { t } from '../lib/i18n'

type Row = {
  id: string; title: string; owner_name: string; platforms: string[]; scan_status: string; scan_note: string
  has_web: boolean; has_download: boolean; links: string[]; reports: number; reject_reason: string; is_update: boolean; updated_at: string
}

export function GameReview() {
  const [rows, setRows] = useState<Row[] | null>(null)
  const [changes, setChanges] = useState<Record<string, ReturnType<typeof changesOf>>>({})
  const [reason, setReason] = useState<Record<string, string>>({})
  const [error, setError] = useState('')
  const load = useCallback(async () => {
    const { data, error: e } = await supabase.rpc('admin_games_queue')
    if (e) setError(errorText(e))
    const queue = (data ?? []) as Row[]
    const ids = queue.filter((r) => r.is_update).map((r) => r.id)
    if (ids.length) {
      const [now, next] = await Promise.all([supabase.from('hub_games').select('*').in('id', ids), supabase.from('hub_drafts').select('*').in('game_id', ids)])
      const games = (now.data ?? []) as HubGame[]
      setChanges(Object.fromEntries(((next.data ?? []) as GameDraft[]).map((d) => [d.game_id, changesOf(games.find((g) => g.id === d.game_id)!, d.data)])))
    }
    setRows(queue)
  }, [])
  useEffect(() => {
    void load()
  }, [load])

  async function decide({ id, updated_at }: Row, decision: 'approve' | 'reject') {
    setError('')
    const { error: e } = await supabase.rpc('admin_review_game', { p_id: id, p_decision: decision, p_reason: reason[id] ?? '', p_seen: updated_at })
    await load()
    if (e) setError(errorText(e))
  }

  if (!rows) return <Spinner />
  return (
    <div className="space-y-3">
      {error && <Notice tone="caution">{error}</Notice>}
      {rows.length === 0 && <EmptyState title={t('Nothing to review')} />}
      {rows.map((r) => (
        <Card key={r.id} className="space-y-2 p-4">
          <p className="text-[15px] font-medium text-ink-950">{r.title}{r.is_update && <span className="ml-2 rounded-[6px] bg-accent-tint px-2 py-0.5 text-xs text-accent-strong">{t('Update of a live game')}</span>}</p>
          <p className="text-sm text-ink-700">
            {t('by')} {r.owner_name} · {r.platforms.map(platformLabel).join(', ')}
            {r.has_web && t(' · browser')}{r.has_download && t(' · file')}{r.links.length > 0 && t(' · link')}
          </p>
          <p className="text-sm text-ink-700">
            {t('Scan:')} {r.scan_status === 'none' ? t('not scanned') : r.scan_status}{r.scan_note ? ` (${r.scan_note})` : ''}
            {r.reports > 0 && t(' · {reports} report(s): {reject_reason}', { reports: r.reports, reject_reason: r.reject_reason })}
          </p>
          {r.links.map((l) => <p key={l} className="break-all text-xs text-ink-500">{l}</p>)}
          {r.is_update && (
            <dl className="space-y-2 text-sm">
              {(changes[r.id] ?? []).map((c) => (
                <div key={c.label} className="rounded-[10px] bg-ink-100/60 px-3 py-2">
                  <dt className="text-xs font-medium text-ink-700">{t(c.label)}</dt>
                  {c.file ? <dd className="text-ink-950">{c.to ? t('New file') : t('Removed')}</dd> : (
                    <dd className="grid gap-x-4 gap-y-1 break-words sm:grid-cols-2">
                      <span className="min-w-0 whitespace-pre-line text-ink-500"><span className="sr-only">{t('Old:')} </span>{c.from || t('(empty)')}</span>
                      <span className="min-w-0 whitespace-pre-line text-ink-950"><span className="sr-only">{t('New:')} </span>{c.to || t('(empty)')}</span>
                    </dd>
                  )}
                </div>
              ))}
            </dl>
          )}
          <Link to={`/games/g/${r.id}${r.is_update ? '?new=1' : ''}`} className="text-sm underline">{t('Open the page (play it, check the pictures)')}</Link>
          <input className={inputClass} placeholder={t('Reason if you reject')} value={reason[r.id] ?? ''} onChange={(e) => setReason((x) => ({ ...x, [r.id]: e.target.value }))} />
          <div className="grid grid-cols-2 gap-2">
            <Button onClick={() => void decide(r, 'approve')}>{t('Approve')}</Button>
            <Button kind="danger" onClick={() => void decide(r, 'reject')}>{t('Reject')}</Button>
          </div>
        </Card>
      ))}
    </div>
  )
}
