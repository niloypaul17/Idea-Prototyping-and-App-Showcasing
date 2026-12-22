// The Games card near the top of Home: colourful, with the six game icons bobbing and a light sweep, so it
// stands out on phones (owner asked for it to be eye-catching). Shows the game streak and how many of
// today's games are left. Styles: games.css (.games-entry).
import { Link } from 'react-router'
import { ChevronRight, Flame } from 'lucide-react'
import { useGames } from '../hooks/useGames'
import { GAME_LIST } from './meta'
import './games.css'
import { t } from '../lib/i18n'

export function GamesEntry() {
  const { summary } = useGames()
  const played = summary?.plays_today.length ?? 0
  const left = GAME_LIST.length - played
  const streak = summary?.streak ?? 0
  const wonToday = summary ? summary.won_days.includes(summary.today) : false
  const keptToday = summary
    ? (summary.streak_days ?? summary.won_days).includes(summary.today)
    : false
  const line = !summary
    ? 'Six quick daily puzzles'
    : left === 0
      ? 'All six played today. Come back tomorrow.'
      : wonToday
        ? `${left} more ${left === 1 ? 'game' : 'games'} today`
        : streak > 0 && !keptToday
          ? `Win one or help today to keep your ${streak}-day streak`
          : streak > 0
            ? `Streak kept today. ${left} ${left === 1 ? 'game' : 'games'} left to play`
            : 'Win one to start your streak. 7 days = +1 Shabash point'

  return (
    <Link
      to="/games/daily"
      className="games-entry mb-4 flex items-center gap-3 rounded-[24px] p-4 transition-transform active:scale-[0.99]"
      aria-label={t('Games. {line}', { line })}
    >
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-2 text-[20px] font-semibold leading-6">
          {t('Daily games')}
          {streak > 0 && (
            <span className="inline-flex items-center gap-0.5 rounded-md bg-white/20 px-2 py-0.5 text-[13px] tabular-nums">
              <Flame size={13} strokeWidth={2} /> {streak}
            </span>
          )}
        </p>
        <p className="mt-0.5 text-[13px] leading-5 text-white/90">{line}</p>
        <div className="mt-2.5 flex gap-1.5" aria-hidden>
          {GAME_LIST.map((g) => {
            const Icon = g.icon
            const done = summary?.plays_today.some((p) => p.game === g.id)
            return (
              <span
                key={g.id}
                className={`games-entry-icon flex size-8 items-center justify-center rounded-[10px] ${
                  done ? 'bg-white text-[#0b5e3b]' : 'bg-white/20 text-white'
                }`}
              >
                <Icon size={16} strokeWidth={1.9} />
              </span>
            )
          })}
        </div>
      </div>
      <span className="games-entry-cta flex h-11 shrink-0 items-center gap-0.5 rounded-[10px] pl-4 pr-3 text-[15px] font-semibold">
        {t('Play')} <ChevronRight size={17} strokeWidth={2.25} />
      </span>
    </Link>
  )
}
