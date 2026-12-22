// One game (/games/:id). The first finished play of the day is today's scored play: its answer goes to
// the server, which scores it (src/lib/games.ts -> Edge Function `games`). After that the game can be
// played again for practice: a fresh random puzzle, scored here, nothing stored.
import { lazy, Suspense, useEffect, useMemo, useRef, useState, type ComponentType, type LazyExoticComponent } from 'react'
import { Link, Navigate, useParams } from 'react-router'
import { ArrowLeft, Award, CirclePlus, Flame, RotateCcw, Wallet } from 'lucide-react'
import { Button, Notice, Spinner } from '../components/ui'
import { useGames } from '../hooks/useGames'
import { gameMeta } from '../games/meta'
import { GameError, loadSafePuzzle, revealRound, startPlay, submitGame, type SubmitResult } from '../lib/games'
import { badgeLabel } from '../lib/gameStreak'
import { CLIENT_GAMES, SERVER_PUZZLE } from '../games/registry'
import { dailySeed, type GameId, type GameResult } from '../../supabase/functions/_shared/games/core.ts'
import type { ScreenProps } from '../games/types'
import '../games/games.css'
import { t } from '../lib/i18n'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyScreen = ComponentType<ScreenProps<any, any>>
const SCREENS: Record<GameId, LazyExoticComponent<AnyScreen>> = {
  'relay-rush': lazy(() => import('../games/RelayRush')),
  'twin-trails': lazy(() => import('../games/TwinTrails')),
  'spare-dash': lazy(() => import('../games/SpareDash')),
  'safe-or-not': lazy(() => import('../games/SafeOrNot')),
  'how-far': lazy(() => import('../games/HowFar')),
  'handshake-beat': lazy(() => import('../games/HandshakeBeat')),
}

type Outcome = { practice: true; result: GameResult } | { practice: false; server: SubmitResult }

export default function GamePlay() {
  const { id = '' } = useParams()
  const meta = gameMeta(id)
  const { summary, error, reload } = useGames()
  const [practiceSeed, setPracticeSeed] = useState<number | null>(null)
  const [outcome, setOutcome] = useState<Outcome | null>(null)
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState<string | null>(null)
  const [round, setRound] = useState(0) // remounts the game for a new practice puzzle
  const finished = useRef(false) // a finished game is handled once, even if a screen reports it twice

  const playedToday = Boolean(summary?.plays_today.some((p) => p.game === id))
  const practice = practiceSeed !== null || playedToday
  const seed = practiceSeed ?? (summary && meta ? dailySeed(meta.id, summary.today) : null)
  const def = meta ? CLIENT_GAMES[meta.id] : null
  const fromServer = Boolean(meta && SERVER_PUZZLE.includes(meta.id))
  const local = useMemo(() => (def && !fromServer && seed !== null ? def.make(seed) : null), [def, fromServer, seed])

  // Safe or Not?: the cards come from the server without answers (practice: a random puzzle and its seed)
  const [remote, setRemote] = useState<{ key: string; seed: number | null; puzzle: unknown } | null>(null)
  const [remoteError, setRemoteError] = useState<string | null>(null)
  const remoteKey = `${practice}-${round}`
  useEffect(() => {
    if (!fromServer || !summary) return
    let live = true
    loadSafePuzzle(practice)
      .then((r) => live && setRemote({ key: remoteKey, seed: r.seed, puzzle: r.puzzle }))
      .catch((e) => live && setRemoteError(e instanceof Error ? e.message : 'Could not load the cards.'))
    return () => {
      live = false
    }
  }, [fromServer, summary, practice, remoteKey])
  const puzzle = fromServer ? (remote?.key === remoteKey ? remote.puzzle : null) : local

  // what the server revealed round by round (Safe or Not? practice is scored from these)
  const revealed = useRef<unknown[]>([])
  const today = summary?.today
  const reveal =
    meta && today && (meta.id === 'safe-or-not' || (meta.id === 'how-far' && !practice))
      ? async (index: number, answer: unknown) => {
          const r = await revealRound(meta.id, index, answer, today, practice ? remote?.seed : undefined)
          revealed.current[index] = r
          return r
        }
      : undefined
  const onStart = meta?.id === 'handshake-beat' && !practice && today ? () => startPlay(meta.id, today) : undefined

  if (!meta || !def) return <Navigate to="/games/daily" replace />
  const Screen = SCREENS[meta.id]

  async function done(answer: unknown) {
    if (!def || !puzzle || !meta || !summary || finished.current) return
    finished.current = true
    if (practice) {
      // Safe or Not?: score against the answers the server revealed
      const full = fromServer
        ? { cards: (puzzle as { cards: object[] }).cards.map((c, i) => ({ ...c, ...(revealed.current[i] as object) })) }
        : puzzle
      const checked = def.check(full, answer)
      const result: GameResult = checked
        ? def.score(full, checked)
        : { score: 0, max: 10, won: false, detail: 'That answer did not fit the puzzle' }
      setOutcome({ practice: true, result })
      return
    }
    setSending(true)
    setSendError(null)
    try {
      const server = await submitGame(meta.id, answer, summary.today)
      setOutcome({ practice: false, server })
      reload()
    } catch (e) {
      finished.current = false // let them send it again
      setSendError(e instanceof Error ? e.message : 'Could not save your play.')
      if (e instanceof GameError && e.status === 409) {
        reload() // midnight passed: load the new day's puzzle (nothing was stored)
        setRound((n) => n + 1)
      }
    } finally {
      setSending(false)
    }
  }

  function practiceAgain() {
    finished.current = false
    revealed.current = []
    setSendError(null)
    setOutcome(null)
    setPracticeSeed(Math.floor(Math.random() * 2 ** 31))
    setRound((n) => n + 1)
  }

  const Icon = meta.icon
  return (
    <div className="mx-auto w-full max-w-[720px] pb-8">
      <header className="flex items-center gap-2 px-2 pt-3">
        <Link
          to="/games/daily"
          className="flex size-11 items-center justify-center rounded-[10px] text-ink-700 hover:bg-ink-100"
          aria-label={t('Back to games')}
        >
          <ArrowLeft size={20} strokeWidth={1.5} />
        </Link>
        <span
          className="flex size-9 items-center justify-center rounded-[12px] text-white"
          style={{ background: meta.color }}
        >
          <Icon size={18} strokeWidth={1.75} />
        </span>
        <div className="min-w-0">
          <h1 className="truncate text-[19px] font-semibold leading-6 text-ink-950">{meta.title}</h1>
          <p className="truncate text-[13px] leading-4 text-ink-500">{meta.rule}</p>
        </div>
        {practice && !(outcome && !outcome.practice) && (
          <span className="ml-auto shrink-0 rounded-md bg-ink-100 px-2.5 py-1 text-[12px] font-medium text-ink-700">
            {t('Practice')}
          </span>
        )}
      </header>

      <div className="px-4 pt-3">
        {error && <Notice>{error}</Notice>}
        {remoteError && <Notice>{remoteError}</Notice>}
        {practice && !outcome && playedToday && practiceSeed === null && (
          <div className="mb-3">
            <Notice tone="info">{t('You played today\'s puzzle. This one is for practice: it is not counted.')}</Notice>
          </div>
        )}
        {sendError && (
          <div className="mb-3">
            <Notice>{sendError}</Notice>
          </div>
        )}
        {!puzzle ? (
          <Spinner />
        ) : (
          <Suspense fallback={<Spinner />}>
            <Screen
              key={`${seed}-${round}`}
              puzzle={puzzle}
              onDone={done}
              color={meta.color}
              busy={sending}
              reveal={reveal}
              onStart={onStart}
            />
          </Suspense>
        )}
      </div>

      {outcome && <ResultSheet outcome={outcome} onPractice={practiceAgain} />}
    </div>
  )
}

function ResultSheet({ outcome, onPractice }: { outcome: Outcome; onPractice: () => void }) {
  const server = outcome.practice ? null : outcome.server
  // on a repeat, show the play stored earlier today: that is the one that counts
  const result: GameResult = outcome.practice
    ? outcome.result
    : outcome.server.repeat && outcome.server.play
      ? { ...outcome.server.play, detail: 'Your first play today is the one that counts' }
      : outcome.server.result
  return (
    <div className="fixed inset-0 z-[1200] flex items-end justify-center bg-ink-950/30 p-3 md:items-center" role="dialog" aria-modal="true" aria-label={t('Result')}>
      <div className="game-result-pop glass-strong w-full max-w-[440px] rounded-[20px] p-5 pb-[calc(20px+env(safe-area-inset-bottom))]">
        <p className="text-[13px] font-medium text-ink-500">
          {outcome.practice ? t('Practice, not counted') : server?.repeat ? t('Already played today') : t('Today\'s puzzle')}
        </p>
        <h2 className="mt-1 text-[26px] font-semibold leading-8 text-ink-950">
          {result.won ? t('You won') : t('Not this time')}
        </h2>
        <p className="mt-1 text-[15px] leading-6 text-ink-700">{result.detail}</p>
        <p className="mt-3 text-[32px] font-medium tabular-nums text-ink-950">
          {result.score}
          <span className="text-[18px] text-ink-500">/{result.max}</span>
        </p>

        {server && !server.repeat && (
          <ul className="mt-3 space-y-2 text-[15px] text-ink-900">
            <li className="flex items-center gap-2">
              <CirclePlus size={18} strokeWidth={1.5} className="text-accent-strong" /> +{server.points} {t('points')}
            </li>
            {result.won && (
              <li className="flex items-center gap-2">
                <Flame size={18} strokeWidth={1.5} className="text-[#ff6a3d]" /> {server.streak}{' '}
                {server.streak === 1 ? t('day') : t('days')} {t('in a row')}
              </li>
            )}
            {server.credit > 0 && (
              <li className="flex items-center gap-2 font-semibold text-accent-strong">
                <Wallet size={18} strokeWidth={1.5} /> {t('+1 Shabash point for your 7-day streak')}
              </li>
            )}
            {server.new_badges.map((b) => (
              <li key={b} className="flex items-center gap-2">
                <Award size={18} strokeWidth={1.5} className="text-[#e08a1e]" /> {t('New badge:')} {badgeLabel(b)}
              </li>
            ))}
          </ul>
        )}

        <div className="mt-5 grid grid-cols-2 gap-2">
          <Button kind="secondary" onClick={onPractice}>
            <RotateCcw size={16} strokeWidth={1.75} /> {t('Practice')}
          </Button>
          <Link to="/games/daily" className="btn-primary">
            {t('All games')}
          </Link>
        </div>
      </div>
    </div>
  )
}
