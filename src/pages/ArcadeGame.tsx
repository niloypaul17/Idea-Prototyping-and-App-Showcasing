// One community game's own page (its looks are in GameFace). Browser games run in the sandbox (SandboxPlayer).
// While an edit waits for review, its maker and the admins can switch between the live page and the new one (?new=1).
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router'
import { Flag, Pencil, ShieldAlert, ShieldCheck, SquarePen, Trash2 } from 'lucide-react'
import { supabase, errorText } from '../lib/supabase'
import { useSession } from '../hooks/useSession'
import { downloadUrl, mediaUrl } from '../lib/gameHubApi'
import { rating, withDraft, type GameDraft, type HubGame } from '../lib/gameHub'
import { GameFace } from '../components/GameFace'
import { SandboxPlayer } from '../components/SandboxPlayer'
import { ShareAfter } from '../components/ShareAfter'
import { BackButton, Notice, Spinner } from '../components/ui'
import { GameComments } from '../components/GameComments'
import { t as tr } from '../lib/i18n'

export default function ArcadeGame() {
  const { id = '' } = useParams()
  const { session } = useSession()
  const me = session?.user.id ?? ''
  const navigate = useNavigate()
  const [saved, setG] = useState<HubGame | null | undefined>(undefined)
  const [draft, setDraft] = useState<GameDraft | null>(null) // only its maker and the admins get one
  const [query, setQuery] = useSearchParams()
  const [owner, setOwner] = useState('a Haatmilao member')
  const [playing, setPlaying] = useState(false)
  const here = useLocation()
  const stage = useRef<HTMLDivElement>(null)
  const [mineStars, setMineStars] = useState<number | null>(null)
  const [msg, setMsg] = useState('')
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    const [{ data }, { data: d }] = await Promise.all([
      supabase.from('hub_games').select('*').eq('id', id).maybeSingle(),
      supabase.from('hub_drafts').select('*').eq('game_id', id).maybeSingle(),
    ])
    const game = data as HubGame | null
    setDraft(d as GameDraft | null)
    setG(game)
    if (!game) return
    void supabase.from('profiles').select('full_name').eq('id', game.owner_id).maybeSingle().then(({ data: p }) => p?.full_name && setOwner(p.full_name))
    void supabase.rpc('my_game_rating', { p_id: id }).then(({ data: s }) => setMineStars((s as number | null) ?? null))
  }, [id])
  useEffect(() => {
    void load()
  }, [load])

  // Play on a post or a story starts the game at once
  const asked = Boolean((here.state as { play?: boolean } | null)?.play && saved?.status === 'approved' && saved.web_file)
  useEffect(() => {
    if (!asked) return
    setPlaying(true)
    void supabase.rpc('count_play', { p_id: id }).then()
    void navigate(`${here.pathname}${here.search}`, { replace: true, state: null }) // not again on the way back
  }, [asked, here, id, navigate])
  useEffect(() => {
    if (playing) stage.current?.scrollIntoView({ block: 'center' })
  }, [playing])

  if (saved === undefined)
    return (
      <div className="mx-auto max-w-4xl px-4 pt-4 lg:max-w-[1200px]">
        <BackButton />
        <Spinner shape="profile" rows={1} />
      </div>
    )
  if (!saved)
    return (
      <div className="page p-6 text-center">
        <p className="text-ink-700">{tr('This game isn’t available.')}</p>
        <Link to="/games" className="mt-4 inline-block underline">{tr('Back to games')}</Link>
      </div>
    )

  const showNew = Boolean(draft) && query.get('new') === '1'
  const g = showNew ? withDraft(saved, draft!) : saved
  const isOwner = g.owner_id === me
  const live = g.status === 'approved'
  const r = rating(g)

  async function play() {
    setPlaying(true)
    if (live && !showNew) void supabase.rpc('count_play', { p_id: id }).then()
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
    navigate('/games', { replace: true })
  }

  return (
      <GameFace
        g={g}
        onPlay={() => void play()}
        playing={playing}
        onDownload={() => void download()}
        corner={<BackButton className="absolute! left-3 top-3 bg-black/55 text-white hover:bg-black/70" />}
        notice={<>
          {g.status !== 'approved' && (isOwner || !live) && (
            <Notice tone={g.status === 'rejected' ? 'caution' : 'info'}>
              {g.status === 'pending' && tr('Waiting for review. A main admin checks every game before other people can see it.')}
              {g.status === 'rejected' && tr('Not accepted{v1}. You can edit it and send it again.', { v1: g.reject_reason ? `: ${g.reject_reason}` : '' })}
              {g.status === 'removed' && tr('This game was removed.')}
            </Notice>
          )}
          {draft && (
            <Notice tone={draft.status === 'rejected' ? 'caution' : 'info'}>
              {draft.status === 'rejected'
                ? tr('The new version was not accepted{v1}. The old one stays online.', { v1: draft.reject_reason ? `: ${draft.reject_reason}` : '' })
                : tr('Your new version waits for review. People still see the old one.')}{' '}
              <button type="button" className="font-semibold underline" onClick={() => setQuery(showNew ? {} : { new: '1' }, { replace: true })}>
                {showNew ? tr('Show the live page') : tr('Show the new version')}
              </button>
            </Notice>
          )}
        </>}
        middle={<>
          {g.dl_file && (
            <p className="flex items-start gap-2 text-sm opacity-90">
              {g.scan_status === 'clean' ? <ShieldCheck size={16} className="mt-1 shrink-0" aria-hidden /> : <ShieldAlert size={16} className="mt-1 shrink-0" aria-hidden />}
              {g.scan_status === 'clean' && tr('Scanned: no threats found. Still, only run files from people you trust.')}
              {g.scan_status === 'none' && tr('Not virus-scanned. Only run files from people you trust, and keep your antivirus on.')}
              {g.scan_status === 'error' && tr('The scan could not finish. Only run files from people you trust.')}
              {g.scan_status === 'flagged' && tr('Flagged by the scanner ({v1}). The download is switched off.', { v1: g.scan_note || 'possible threat' })}
            </p>
          )}
          {playing && g.web_file && <div ref={stage} className="min-h-[260px]"><SandboxPlayer key={g.web_file} game={g} /></div>}
          {error && <Notice tone="caution">{error}</Notice>}
          {msg && <Notice tone="info">{msg}</Notice>}
        </>}
        aside={
            <aside className="space-y-4 self-start rounded-xl p-4 text-sm" style={{ background: 'rgba(127,127,127,0.12)' }}>
              <p>{tr('By')} <span className="font-semibold">{owner}</span></p>
              <p>{tr('Version')} {g.version} · {tr(g.genre)}</p>
              <p>{g.plays} {g.plays === 1 ? tr('player') : tr('players')}{r ? tr(' · {r} of 5 ({rating_count})', { r, rating_count: g.rating_count }) : ''}</p>
              {g.tags.length > 0 && <p className="opacity-80">{g.tags.map((x) => `#${x}`).join(' ')}</p>}
              {live && (
                <ShareAfter auto="new" className="flex min-h-11 items-center gap-1 underline" item={{ event: { kind: 'game', ref: g.id, title: g.title }, title: g.title, words: tr('Try this game: {title}', { title: g.title }), under: [g.tagline], photo: mediaUrl(g.cover_path) || undefined }}>
                  <SquarePen size={14} aria-hidden /> {tr('Share it in a post or story')}
                </ShareAfter>
              )}
              <div className="flex flex-wrap gap-2 pt-1">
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
        }
      >
          <GameComments gameId={g.id} live={live} isOwner={isOwner} me={me} mineStars={mineStars} onRate={(n) => void rate(n)} ratingLine={r ? tr('{r} out of 5 stars from {rating_count} ratings', { r, rating_count: g.rating_count }) : tr('No ratings yet')} />
      </GameFace>
  )
}
