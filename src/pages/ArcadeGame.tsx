// One community game's own page, laid out like an itch.io game page: a cover banner, a line saying what
// platforms it is for, big Play / Download buttons, the description and screenshots, and the creator's colours.
// Plain text only (no html from creators). Browser games run in the sandbox (SandboxPlayer).
import { useCallback, useEffect, useState, type CSSProperties } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { Download, ExternalLink, Flag, Pencil, Play, ShieldAlert, ShieldCheck, Trash2 } from 'lucide-react'
import { supabase, errorText } from '../lib/supabase'
import { useSession } from '../hooks/useSession'
import { downloadUrl, mediaUrl } from '../lib/gameHubApi'
import { formatSize, pageTheme, platformLabel, rating, type HubGame } from '../lib/gameHub'
import { SandboxPlayer } from '../components/SandboxPlayer'
import { BackButton, Notice, Spinner } from '../components/ui'
import { GameComments } from '../components/GameComments'
import { t as tr } from '../lib/i18n'

export default function ArcadeGame() {
  const { id = '' } = useParams()
  const { session } = useSession()
  const me = session?.user.id ?? ''
  const navigate = useNavigate()
  const [g, setG] = useState<HubGame | null | undefined>(undefined)
  const [owner, setOwner] = useState('a Haatmilao member')
  const [playing, setPlaying] = useState(false)
  const [mineStars, setMineStars] = useState<number | null>(null)
  const [msg, setMsg] = useState('')
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    const { data } = await supabase.from('hub_games').select('*').eq('id', id).maybeSingle()
    const game = data as HubGame | null
    setG(game)
    if (!game) return
    void supabase.from('profiles').select('full_name').eq('id', game.owner_id).maybeSingle().then(({ data: p }) => p?.full_name && setOwner(p.full_name))
    void supabase.rpc('my_game_rating', { p_id: id }).then(({ data: s }) => setMineStars((s as number | null) ?? null))
  }, [id])
  useEffect(() => {
    void load()
  }, [load])

  if (g === undefined)
    return (
      <div className="mx-auto max-w-4xl px-4 pt-3 lg:max-w-[1200px]">
        <BackButton />
        <Spinner shape="profile" rows={1} />
      </div>
    )
  if (!g)
    return (
      <div className="page p-6 text-center">
        <p className="text-ink-700">{tr('This game isn’t available.')}</p>
        <Link to="/games" className="mt-3 inline-block underline">{tr('Back to games')}</Link>
      </div>
    )

  const t = pageTheme(g.theme)
  const isOwner = g.owner_id === me
  const live = g.status === 'approved'
  const style = { background: t.bg, color: t.fg, '--accent': t.accent, '--on-accent': t.onAccent } as CSSProperties
  const btn = 'inline-flex h-11 items-center gap-2 rounded-[10px] px-5 text-[15px] font-semibold disabled:opacity-50'
  const r = rating(g)
  const downloadable = g.platforms.filter((p) => p !== 'web')

  async function play() {
    setPlaying(true)
    if (live) void supabase.rpc('count_play', { p_id: id }).then()
  }
  async function download() {
    setError('')
    try {
      if (g!.dl_file) window.location.href = await downloadUrl(g!.dl_file, g!.dl_name ?? 'game.zip')
    } catch (e) {
      setError(errorText(e))
    }
  }
  async function rate(n: number) {
    const { error: e } = await supabase.rpc('rate_game', { p_id: id, p_stars: n })
    if (e) return setError(errorText(e))
    setMineStars(n)
    void load()
  }
  async function report() {
    const reason = window.prompt('What is wrong with this game? (a few words)')
    if (!reason || reason.trim().length < 3) return
    const { error: e } = await supabase.rpc('report_game', { p_id: id, p_reason: reason })
    setMsg(e ? errorText(e) : tr('Thank you. The admins will look at it.'))
  }
  async function remove() {
    if (!window.confirm(tr('Delete this game?'))) return
    await supabase.rpc('delete_game', { p_id: id })
    navigate('/games')
  }

  return (
    <div className="min-h-full pb-10" style={style}>
      <div className="mx-auto max-w-4xl lg:max-w-[1200px]">
        <div className="relative">
          {g.cover_path ? (
            <img src={mediaUrl(g.cover_path)} alt="" className="max-h-[360px] w-full object-cover" />
          ) : (
            <div className="h-28" style={{ background: t.accent }} />
          )}
          <BackButton className="absolute! left-3 top-3 bg-black/55 text-white hover:bg-black/70" />
        </div>

        <div className="space-y-4 px-4 pt-4">
          {g.status !== 'approved' && (isOwner || !live) && (
            <Notice tone={g.status === 'rejected' ? 'caution' : 'info'}>
              {g.status === 'pending' && tr('Waiting for review. A main admin checks every game before other people can see it.')}
              {g.status === 'rejected' && tr('Not accepted{v1}. You can edit it and send it again.', { v1: g.reject_reason ? `: ${g.reject_reason}` : '' })}
              {g.status === 'removed' && tr('This game was removed.')}
            </Notice>
          )}
          <div>
            <h1 className="text-[26px] font-bold leading-tight">{g.title}</h1>
            {g.tagline && <p className="mt-1 opacity-80">{g.tagline}</p>}
            <p className="mt-2 text-sm opacity-80">
              {downloadable.length > 0 && tr('A downloadable game for {v1}', { v1: downloadable.map(platformLabel).join(', ') })}
              {downloadable.length > 0 && g.platforms.includes('web') && ' · '}
              {g.platforms.includes('web') && tr('Play in your browser')}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {g.web_file && (
              <button type="button" className={btn} style={{ background: t.accent, color: t.onAccent }} onClick={() => void play()}>
                <Play size={18} aria-hidden /> {tr('Play in browser')}
              </button>
            )}
            {g.dl_file && (
              <button type="button" className={btn} style={{ background: t.accent, color: t.onAccent }} disabled={g.scan_status === 'flagged'} onClick={() => void download()}>
                <Download size={18} aria-hidden /> {tr('Download')} {g.dl_size ? `(${formatSize(g.dl_size)})` : ''}
              </button>
            )}
            {g.external_url && (
              <a
                href={g.external_url}
                target="_blank"
                rel="noopener noreferrer nofollow"
                className={btn}
                style={{ background: g.dl_file || g.web_file ? 'transparent' : t.accent, color: g.dl_file || g.web_file ? t.fg : t.onAccent, border: `1.5px solid ${t.accent}` }}
                onClick={(e) => !window.confirm(tr('You are leaving Haatmilao. Only download from people you trust. Continue?')) && e.preventDefault()}
              >
                <ExternalLink size={18} aria-hidden /> {tr('Get it (outside link)')}
              </a>
            )}
          </div>

          {g.dl_file && (
            <p className="flex items-start gap-2 text-sm opacity-90">
              {g.scan_status === 'clean' ? <ShieldCheck size={16} className="mt-0.5 shrink-0" aria-hidden /> : <ShieldAlert size={16} className="mt-0.5 shrink-0" aria-hidden />}
              {g.scan_status === 'clean' && tr('Scanned: no threats found. Still, only run files from people you trust.')}
              {g.scan_status === 'none' && tr('Not virus-scanned. Only run files from people you trust, and keep your antivirus on.')}
              {g.scan_status === 'error' && tr('The scan could not finish. Only run files from people you trust.')}
              {g.scan_status === 'flagged' && tr('Flagged by the scanner ({v1}). The download is switched off.', { v1: g.scan_note || 'possible threat' })}
            </p>
          )}

          {playing && g.web_file && <SandboxPlayer game={g} />}
          {error && <Notice tone="caution">{error}</Notice>}
          {msg && <Notice tone="info">{msg}</Notice>}

          <div className="grid gap-5 md:grid-cols-[1fr_260px]">
            <div className="space-y-4">
              {g.description && <p className="whitespace-pre-line break-words text-base leading-6">{tr(g.description)}</p>}
              {g.shots.length > 0 && (
                <div className="grid grid-cols-2 gap-2">
                  {g.shots.map((s) => (
                    <img key={s} src={mediaUrl(s)} alt={tr('Screenshot')} loading="lazy" className="w-full rounded-[10px] object-cover" />
                  ))}
                </div>
              )}
            </div>
            <aside className="space-y-3 rounded-[12px] p-3 text-sm" style={{ background: 'rgba(127,127,127,0.12)' }}>
              <p>{tr('By')} <span className="font-semibold">{owner}</span></p>
              <p>{tr('Version')} {g.version} · {g.genre}</p>
              <p>{g.plays} {g.plays === 1 ? tr('player') : tr('players')}{r ? tr(' · {r} of 5 ({rating_count})', { r, rating_count: g.rating_count }) : ''}</p>
              {g.tags.length > 0 && <p className="opacity-80">{g.tags.map((x) => `#${x}`).join(' ')}</p>}
              <div className="flex flex-wrap gap-3 pt-1">
                {isOwner && (
                  <>
                    <Link to={`/games/g/${g.id}/edit`} className="flex items-center gap-1 underline"><Pencil size={14} aria-hidden /> {tr('Edit')}</Link>
                    <button type="button" className="flex items-center gap-1 underline" onClick={() => void remove()}><Trash2 size={14} aria-hidden /> {tr('Delete')}</button>
                  </>
                )}
                {live && !isOwner && (
                  <button type="button" className="flex items-center gap-1 underline" onClick={() => void report()}><Flag size={14} aria-hidden /> {tr('Report')}</button>
                )}
              </div>
            </aside>
          </div>

          <GameComments gameId={g.id} live={live} isOwner={isOwner} me={me} mineStars={mineStars} onRate={(n) => void rate(n)} ratingLine={r ? `${r} of 5 from ${g.rating_count} ${g.rating_count === 1 ? 'rating' : 'ratings'}` : 'No ratings yet'} />
        </div>
      </div>
    </div>
  )
}
