// "My games" (third tab under Games on a computer; phones have a short list on the Games page): every game I
// uploaded with how it is doing, and what I can do with it. An edit of a live game waits as a draft.
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router'
import { ExternalLink, Gamepad2, Palette, Pencil, Plus, Trash2, Undo2, UploadCloud } from 'lucide-react'
import { supabase, errorText } from '../lib/supabase'
import { useSession } from '../hooks/useSession'
import { mediaUrl } from '../lib/gameHubApi'
import { platformLabel, rating, STATUS_LABEL, type GameDraft, type HubGame } from '../lib/gameHub'
import { Card, EmptyState, LoadFailed, Notice, PageHeader, Spinner } from '../components/ui'
import { num, t } from '../lib/i18n'

const SCAN = {
  none: { label: 'Not scanned' },
  clean: { label: 'No threats found' },
  flagged: { label: 'Flagged, download switched off' },
  error: { label: 'The scan could not finish' },
}

export default function MyGames() {
  const me = useSession().session?.user.id ?? ''
  const [games, setGames] = useState<HubGame[] | null>(null)
  const [drafts, setDrafts] = useState<Record<string, GameDraft>>({})
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    if (!me) return
    const { data, error: e } = await supabase.from('hub_games').select('*').eq('owner_id', me).order('updated_at', { ascending: false })
    if (e) return setError(errorText(e))
    const mine = (data ?? []) as HubGame[]
    const { data: d } = await supabase.from('hub_drafts').select('*').in('game_id', mine.map((g) => g.id))
    setDrafts(Object.fromEntries(((d ?? []) as GameDraft[]).map((x) => [x.game_id, x])))
    setGames(mine)
  }, [me])
  useEffect(() => {
    void load()
  }, [load])

  async function act(ask: string, fn: 'delete_game' | 'discard_game_draft', id: string) {
    if (!window.confirm(ask)) return
    const { error: e } = await supabase.rpc(fn, { p_id: id })
    setError(e ? errorText(e) : '')
    await load()
  }

  const link = 'btn-glass h-11 px-4 text-sm'
  return (
    <div className="page-wide pb-8">
      <PageHeader title={t('My games')} subtitle={t('How your games are doing, and everything you can change.')} action={
        <Link to="/games/new" className="btn-primary"><Plus size={18} aria-hidden /> {t('Add')}</Link>
      } />
      <div className="space-y-4 px-4 md:px-6">
        {error && (games ? <Notice tone="caution">{error}</Notice> : <LoadFailed error={error} again={() => (setError(''), void load())} />)}
        {!games ? !error && <Spinner shape="card" /> : games.length === 0 ? (
          <EmptyState title={t('No games yet')}>{t('Upload a game you made. An admin checks it, then everyone can play it.')}</EmptyState>
        ) : (
          <div className="pc-cols space-y-4">
            {games.map((g) => {
              const d = drafts[g.id]
              const r = rating(g)
              const scanned = d?.data.dl_file ? d : g
              const facts = [
                [t('Status'), t(STATUS_LABEL[g.status])],
                [t('Version'), d?.data.version && d.data.version !== g.version ? `${g.version} → ${d.data.version}` : g.version],
                [t('Players'), num(g.plays)],
                [t('Rating'), r ? t('{r} of 5 ({rating_count})', { r, rating_count: g.rating_count }) : t('No ratings')],
                ...(g.dl_file || d?.data.dl_file ? [[t('Virus scan'), t(SCAN[scanned.scan_status].label)]] : []),
              ]
              return (
                <Card key={g.id} className="space-y-4 p-4">
                  <div className="flex gap-4">
                    {g.cover_path ? (
                      <img src={mediaUrl(g.cover_path)} alt="" className="h-[90px] w-[144px] shrink-0 rounded-xl object-cover max-sm:w-[96px]" />
                    ) : (
                      <span className="flex h-[90px] w-[144px] shrink-0 items-center justify-center rounded-xl bg-ink-100 text-ink-500 max-sm:w-[96px]"><Gamepad2 size={28} strokeWidth={1.4} aria-hidden /></span>
                    )}
                    <div className="min-w-0">
                      <h2 className="truncate text-base font-semibold text-ink-950">{g.title}</h2>
                      {g.tagline && <p className="line-clamp-2 text-sm text-ink-700">{g.tagline}</p>}
                      <p className="mt-1 text-xs text-ink-500">{g.platforms.map(platformLabel).join(' · ')}</p>
                    </div>
                  </div>
                  <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm xl:grid-cols-3">
                    {facts.map(([k, v]) => (
                      <div key={k}><dt className="text-xs text-ink-500">{k}</dt><dd className="font-medium text-ink-950 tabular-nums">{v}</dd></div>
                    ))}
                  </dl>
                  {g.status !== 'approved' && g.reject_reason && <Notice tone="caution">{t(g.reject_reason)}</Notice>}
                  {d?.status === 'pending' && <Notice tone="info">{t('Your new version waits for review. People still see the old one.')}</Notice>}
                  {d?.status === 'rejected' && <Notice tone="caution">{t('The new version was not accepted{v1}. The old one stays online.', { v1: d.reject_reason ? `: ${d.reject_reason}` : '' })}</Notice>}
                  {(g.status === 'rejected' || d?.status === 'rejected') && <p className="text-sm text-ink-700">{t('Send it in again within 30 days, or its files are deleted.')}</p>}
                  <div className="flex flex-wrap gap-2">
                    <Link to={`/games/g/${g.id}/edit?part=version`} className={link}><UploadCloud size={17} aria-hidden /> {t('New version')}</Link>
                    <Link to={`/games/g/${g.id}/edit?part=look`} className={link}><Palette size={17} aria-hidden /> {t('Change look')}</Link>
                    <Link to={`/games/g/${g.id}/edit`} className={link}><Pencil size={17} aria-hidden /> {t('Edit details')}</Link>
                    <Link to={`/games/g/${g.id}${d ? '?new=1' : ''}`} className={link}><ExternalLink size={17} aria-hidden /> {t('Open page')}</Link>
                    {d && <button type="button" className={link} onClick={() => void act(t('Drop the new version? The page stays as people see it now.'), 'discard_game_draft', g.id)}><Undo2 size={17} aria-hidden /> {t('Drop new version')}</button>}
                    <button type="button" className={`${link} text-urgent`} onClick={() => void act(t('Delete this game?'), 'delete_game', g.id)}><Trash2 size={17} aria-hidden /> {t('Delete')}</button>
                  </div>
                </Card>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
