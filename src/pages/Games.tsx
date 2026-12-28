// Games hub (/games): the game streak, today's and this week's points, the six daily games, the weekly
// leaderboard of my circle, and my badges. A new puzzle every day; winning one keeps the streak going,
// and every 7 days in a row pays +1 credit (rules: migration 20261208090000_games.sql).
import { useEffect, useState, type CSSProperties } from 'react'
import { Link } from 'react-router'
import { Award, Check, ChevronRight, Crown, Flame, Lock, Trophy } from 'lucide-react'
import { PageHeader, Notice, Spinner } from '../components/ui'
import { useGames } from '../hooks/useGames'
import { useSession } from '../hooks/useSession'
import { GAME_LIST } from '../games/meta'
import { loadLeaderboard, type BoardRow, type GameSummary } from '../lib/games'
import {
  ALL_BADGES,
  badgeHint,
  badgeLabel,
  daysToCredit,
  gameWeek,
  nextMilestone,
} from '../lib/gameStreak'
import '../games/games.css'
import { dayLetters } from '../lib/format'
import { num, t } from '../lib/i18n'

export default function Games() {
  const { summary, error } = useGames()
  return (
    <div className="page-wide pb-8">
      <PageHeader
        title={t('Daily games')}
        subtitle={t('A new puzzle every day. One streak for games and helping.')}
      />
      <div className="space-y-4 px-4 md:px-6">
        {error && <Notice>{error}</Notice>}
        {!summary && !error && <Spinner />}
        {summary && (
          <>
            <StreakHero s={summary} />
            <GameGrid s={summary} />
            <Leaderboard />
            <Badges s={summary} />
          </>
        )}
      </div>
    </div>
  )
}

function StreakHero({ s }: { s: GameSummary }) {
  // the one streak: a day counts if you won a game or helped someone (older database: wins only)
  const streakDays = s.streak_days ?? s.won_days
  const week = gameWeek(streakDays, s.today)
  const next = nextMilestone(s.streak)
  const wonToday = s.won_days.includes(s.today)
  const keptToday = streakDays.includes(s.today)
  const toCredit = daysToCredit(s.streak)
  const days = dayLetters()
  return (
    <section className="games-hero rounded-[24px] p-4 text-white">
      <div className="flex items-center gap-3">
        <span className="games-flame flex size-14 shrink-0 items-center justify-center rounded-[18px]">
          <Flame size={30} strokeWidth={1.75} />
        </span>
        <div className="min-w-0">
          <p className="text-[28px] font-semibold leading-8 tabular-nums">
            {s.streak} {s.streak === 1 ? t('day') : t('days')}
          </p>
          <p className="text-sm leading-5 text-white/85">
            {wonToday
              ? t('Won today. See you tomorrow.')
              : keptToday
                ? t('Streak kept today by helping')
                : s.streak
                  ? t('Win a game or help someone today to keep it')
                  : t('Win a game or help someone to start your streak')}
          </p>
        </div>
      </div>
      <ol className="mt-4 grid grid-cols-7 gap-1.5" aria-label={t('This week')}>
        {week.map((d, i) => (
          <li key={d.date} className="flex flex-col items-center gap-1">
            <span
              className={`flex size-8 items-center justify-center rounded-full text-xs font-semibold ${
                d.won ? 'bg-white text-[#0b5e3b]' : 'bg-white/18 text-white/80'
              } ${d.isToday ? 'ring-2 ring-white/90 ring-offset-2 ring-offset-transparent' : ''}`}
            >
              {d.won ? <Check size={15} strokeWidth={2.5} /> : days[i]}
            </span>
          </li>
        ))}
      </ol>
      <div className="mt-4 grid grid-cols-3 gap-2 text-center">
        <Stat label={t('Points today')} value={s.points_today} />
        <Stat label={t('This week')} value={s.points_week} />
        <Stat label={t('To +1 Shabash point')} value={`${num(toCredit)} ${toCredit === 1 ? t('day') : t('days')}`} />
      </div>
      {next && (
        <p className="mt-3 text-sm leading-5 text-white/85">
          {next.days - s.streak === 1
            ? t('1 more day to the {d}-day badge and +{p} points.', { d: next.days, p: next.points })
            : t('{n} more days to the {d}-day badge and +{p} points.', { n: next.days - s.streak, d: next.days, p: next.points })}
        </p>
      )}
    </section>
  )
}

function Stat({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="rounded-[14px] bg-white/14 px-2 py-2">
      <p className="text-[17px] font-semibold tabular-nums">{num(value)}</p>
      <p className="text-xs leading-4 text-white/80">{t(label)}</p>
    </div>
  )
}

function GameGrid({ s }: { s: GameSummary }) {
  return (
    <section aria-label={t('Today\'s games')}>
      <h2 className="mb-2 text-[15px] font-semibold text-ink-950">{t('Today\'s games')}</h2>
      <ul className="grid grid-cols-2 gap-2.5 xl:grid-cols-3">
        {GAME_LIST.map((g) => {
          const play = s.plays_today.find((p) => p.game === g.id)
          const Icon = g.icon
          return (
            <li key={g.id}>
              <Link
                to={`/games/${g.id}`}
                className="game-tile glass flex h-full flex-col rounded-2xl p-3"
                style={{ '--game': g.color } as CSSProperties}
              >
                <span className="game-tile-icon flex size-10 items-center justify-center rounded-[12px] text-white">
                  <Icon size={20} strokeWidth={1.75} />
                </span>
                <span className="mt-2 text-[15px] font-semibold leading-5 text-ink-950">
                  {t(g.title)}
                </span>
                <span className="mt-0.5 flex-1 text-xs leading-4 text-ink-500">{t(g.rule)}</span>
                <span
                  className={`mt-2 inline-flex h-9 items-center gap-1 self-start rounded-[10px] px-3 text-sm font-semibold ${
                    play
                      ? play.won
                        ? 'bg-accent-tint text-accent-strong'
                        : 'bg-ink-100 text-ink-700'
                      : 'game-play-chip text-white'
                  }`}
                >
                  {play ? (
                    <>
                      {play.won && <Check size={13} strokeWidth={2.5} />}
                      {play.score}/{play.max} · +{play.points}
                    </>
                  ) : (
                    <>
                      {t('Play')} <ChevronRight size={13} strokeWidth={2.5} />
                    </>
                  )}
                </span>
              </Link>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

function Leaderboard() {
  const { circles, circle, session } = useSession()
  const [pick, setCircleId] = useState('')
  const circleId = pick || circle?.id || ''
  const [rows, setRows] = useState<BoardRow[] | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    if (!circleId) return
    let alive = true
    loadLeaderboard(circleId)
      .then((r) => alive && (setRows(r), setFailed(false)))
      .catch(() => alive && setFailed(true))
    return () => {
      alive = false
    }
  }, [circleId])

  return (
    <section className="glass rounded-2xl p-4" aria-label={t('Leaderboard')}>
      <div className="flex items-center gap-2">
        <Trophy size={18} strokeWidth={1.5} className="text-caution" />
        <h2 className="text-[15px] font-semibold text-ink-950">{t('This week')}</h2>
        {circles.length > 1 ? (
          <select
            value={circleId}
            onChange={(e) => setCircleId(e.target.value)}
            className="ml-auto h-11 max-w-[160px] rounded-[8px] bg-surface/70 px-2 text-sm text-ink-700"
            aria-label={t('Community')}
          >
            {circles.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        ) : (
          <span className="ml-auto truncate text-sm text-ink-500">{circle?.name}</span>
        )}
      </div>
      {failed && <p className="mt-3 text-sm text-ink-500">{t('Could not load the leaderboard.')}</p>}
      {rows && rows.length === 0 && (
        <p className="mt-3 text-sm text-ink-500">{t('Nobody has points this week yet. Be the first.')}</p>
      )}
      {rows && rows.length > 0 && (
        <ol className="mt-3 space-y-1">
          {rows.map((r) => {
            const mine = r.user_id === session?.user.id
            return (
              <li
                key={r.user_id}
                className={`flex h-10 items-center gap-3 rounded-[10px] px-2 ${mine ? 'bg-accent-tint' : ''}`}
              >
                <span
                  className={`flex size-7 items-center justify-center rounded-full text-sm font-semibold tabular-nums ${
                    r.place === 1
                      ? 'bg-[#f2c94c] text-[#5c4300]'
                      : r.place <= 3
                        ? 'bg-ink-100 text-ink-900'
                        : 'text-ink-500'
                  }`}
                >
                  {r.place === 1 ? <Crown size={14} strokeWidth={2} /> : r.place}
                </span>
                <span className="min-w-0 flex-1 truncate text-[15px] text-ink-900">
                  {r.first_name || t('Someone')}
                  {mine && <span className="text-ink-500"> {t('(you)')}</span>}
                </span>
                <span className="text-[14px] tabular-nums text-ink-700">{r.points}</span>
              </li>
            )
          })}
        </ol>
      )}
    </section>
  )
}

function Badges({ s }: { s: GameSummary }) {
  const earned = new Set(s.badges.map((b) => b.badge))
  return (
    <section aria-label={t('Badges')}>
      <h2 className="mb-2 text-[15px] font-semibold text-ink-950">
        {t('Badges')}{' '}
        <span className="font-normal text-ink-500">
          · {earned.size} {t('of')} {ALL_BADGES.length}
        </span>
      </h2>
      <ul className="grid grid-cols-3 gap-2">
        {ALL_BADGES.map((b) => {
          const on = earned.has(b)
          return (
            <li
              key={b}
              className={`glass-lite flex flex-col items-center rounded-[16px] px-2 py-3 text-center ${on ? '' : 'opacity-60'}`}
            >
              <span
                className={`flex size-10 items-center justify-center rounded-full ${
                  on ? 'game-badge-on text-[#08090b]' : 'bg-ink-100 text-ink-500'
                }`}
              >
                {on ? (
                  <Award size={20} strokeWidth={1.75} />
                ) : (
                  <Lock size={16} strokeWidth={1.75} />
                )}
              </span>
              <span className="mt-1.5 text-xs font-medium leading-4 text-ink-900">
                {badgeLabel(b)}
              </span>
              {!on && (
                <span className="mt-0.5 text-xs leading-4 text-ink-500">{badgeHint(b)}</span>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
