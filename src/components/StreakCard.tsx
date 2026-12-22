// The streak (one for helping and games, owner 7 Dec): the card on Home (StreakCard), the full history on Credits (StreakHistoryCard)
// and a small chip in the top bar /
// sidebar (StreakChip). Rules (paid by the database, see src/lib/streak.ts):
//   a streak day = you helped someone or won a daily game. From day 3 of the streak, +1 credit on each
//   day you help; 5 helping days in a week -> +2. Game rewards: see the Games page.
import { Link } from 'react-router'
import { Flame } from 'lucide-react'
import { dayLetters } from '../lib/format'
import { useStreak } from '../hooks/useStreak'
import { DAILY_FROM, WEEKLY_DAYS, streakHistory } from '../lib/streak'
import { locale, num, t } from '../lib/i18n'

export function StreakCard() {
  const s = useStreak()
  if (!s) return <div className="glass-lite h-[124px] rounded-2xl" aria-hidden />

  const toBonus = DAILY_FROM - s.streak
  const daily = s.dailyBonusNow
    ? t('+1 streak bonus earned today.')
    : s.activeToday
      ? s.streak >= DAILY_FROM
        ? t('Streak kept today. Help someone to earn +1.')
        : t('Streak kept today. Days until each day you help earns +1: {n}.', { n: toBonus })
      : s.streak > 0
        ? t('Help someone or win a game today to keep your {n}-day streak.', { n: s.streak })
        : t('Help someone or win a daily game to start your streak.')
  const weekly =
    s.daysToWeekly === 0
      ? t('Weekly +2 bonus earned.')
      : s.daysToWeekly === 1
        ? t('1 more helping day this week = +2 bonus.')
        : t('{n} more helping days this week = +2 bonus.', { n: s.daysToWeekly })

  return (
    <Link
      to="/wallet"
      className="glass-lite flex items-center gap-4 rounded-2xl p-4 transition-transform active:scale-[0.99]"
      aria-label={t('Streak: {streak} days. {daily} {weekly}', { streak: s.streak, daily, weekly })}
    >
      <WeekRing count={s.weekCount} />
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5 text-[15px] font-semibold text-ink-950">
          <Flame
            size={17}
            strokeWidth={1.75}
            className={s.streak > 0 ? 'text-urgent' : 'text-ink-300'}
            aria-hidden
          />
          {s.streak > 0 ? t('{streak}-day streak', { streak: s.streak }) : t('No streak yet')}
        </p>
        <ol className="mt-2 flex gap-1.5" aria-hidden>
          {s.week.map((d, i) => (
            <li
              key={d.date}
              className={`flex size-6 items-center justify-center rounded-full text-xs font-medium ${
                d.active
                  ? 'bg-accent text-on-accent'
                  : d.isToday
                    ? 'border border-accent-strong text-accent-strong'
                    : 'bg-ink-100 text-ink-500'
              }`}
            >
              {dayLetters()[i]}
            </li>
          ))}
        </ol>
        <p className="mt-2 text-xs leading-4 text-ink-700">{daily}</p>
        <p className="text-xs leading-4 text-ink-500">{weekly}</p>
      </div>
    </Link>
  )
}

// Progress ring toward the weekly bonus: fills one fifth per helping day (animated).
function WeekRing({ count }: { count: number }) {
  const r = 26
  const c = 2 * Math.PI * r
  const done = Math.min(count, WEEKLY_DAYS) / WEEKLY_DAYS
  return (
    <div className="relative size-[84px] shrink-0" aria-hidden>
      <svg viewBox="0 0 64 64" className="size-[84px] -rotate-90">
        <circle cx="32" cy="32" r={r} fill="none" strokeWidth="6" className="stroke-ink-100" />
        <circle
          cx="32"
          cy="32"
          r={r}
          fill="none"
          strokeWidth="6"
          strokeLinecap="round"
          className="stroke-accent-strong transition-[stroke-dashoffset] duration-700 ease-out"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - done)}
        />
      </svg>
      <span className="absolute inset-0 flex flex-col items-center justify-center leading-none">
        <span className="text-[17px] font-semibold tabular-nums text-ink-950">
          {num(`${Math.min(count, WEEKLY_DAYS)}/${WEEKLY_DAYS}`)}
        </span>
        <span className="mt-0.5 text-xs text-ink-500">{t('this week')}</span>
      </span>
    </div>
  )
}

// Small chip for the top bar and sidebar: flame + days in a row.
export function StreakChip({ className = '' }: { className?: string }) {
  const s = useStreak()
  if (!s) return null
  return (
    <Link
      to="/wallet"
      className={`flex h-11 items-center gap-1 rounded-[10px] bg-ink-100/70 px-2.5 text-sm font-semibold tabular-nums text-ink-950 ${className}`}
      aria-label={t('Streak: {streak} days in a row', { streak: s.streak })}
    >
      <Flame
        size={15}
        strokeWidth={2}
        className={s.streak > 0 ? 'text-urgent' : 'text-ink-500'}
        aria-hidden
      />
      {s.streak}
    </Link>
  )
}

// Credits page: the streak in full. Now / best / helping days, and a 12-week grid (one column per
// week, Monday at the top) so people can look back at their history. Green = helped or won a game.
export function StreakHistoryCard() {
  const s = useStreak()
  if (!s) return <div className="glass-lite h-[260px] rounded-2xl" aria-hidden />
  const h = streakHistory([...s.helpDays, ...s.gameDays], s.today, 12)

  return (
    <section className="glass-lite rounded-2xl p-4" aria-labelledby="streak-title">
      <div className="flex items-center justify-between">
        <h2
          id="streak-title"
          className="flex items-center gap-1.5 text-[15px] font-semibold text-ink-950"
        >
          <Flame
            size={17}
            strokeWidth={1.75}
            className={s.streak > 0 ? 'text-urgent' : 'text-ink-300'}
            aria-hidden
          />
          {t('Streak')}
        </h2>
        <span className="text-xs text-ink-500">{t('Last 12 weeks')}</span>
      </div>

      <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
        {[
          [t('Now'), `${num(s.streak)} ${s.streak === 1 ? t('day') : t('days')}`],
          [t('Best'), `${num(h.best)} ${h.best === 1 ? t('day') : t('days')}`],
          [t('Streak days'), num(h.total)],
        ].map(([k, v]) => (
          <div key={k} className="rounded-[12px] bg-ink-100/60 px-2 py-2">
            <dd className="text-[17px] font-semibold tabular-nums text-ink-950">{v}</dd>
            <dt className="text-xs text-ink-500">{k}</dt>
          </div>
        ))}
      </dl>

      {/* the grid: day letters on the left, then one column per week (oldest first) */}
      <div
        className="mt-4 flex justify-center gap-1.5"
        role="img"
        aria-label={t('{total} streak days in the last 12 weeks. Best run {best} days in a row.', { total: h.total, best: h.best })}
      >
        <div className="grid grid-rows-7 gap-1" aria-hidden>
          {dayLetters().map((d, i) => (
            <span
              key={i}
              className="flex h-4 w-3 items-center text-xs font-medium leading-none text-ink-500"
            >
              {i % 2 === 0 ? d : ''}
            </span>
          ))}
        </div>
        <div className="grid grid-flow-col grid-rows-7 gap-1" aria-hidden>
          {h.weeks.flat().map((d) => (
            <span
              key={d.date}
              title={`${new Date(`${d.date}T00:00:00`).toLocaleDateString(locale(), {
                day: 'numeric',
                month: 'short',
              })}${d.helped ? `: ${t('helped or played')}` : ''}`}
              className={`size-4 rounded-[4px] ${
                d.helped
                  ? 'bg-accent ring-1 ring-ink-950/60'
                  : d.isToday
                    ? 'border border-accent-strong'
                    : d.future
                      ? ''
                      : 'bg-ink-100'
              }`}
            />
          ))}
        </div>
      </div>

      <div className="mt-3 flex items-center justify-center gap-3 text-xs text-ink-500">
        <span className="flex items-center gap-1">
          <span className="size-2.5 rounded-[3px] bg-accent ring-1 ring-ink-950/60" /> {t('Helped or won a game')}
        </span>
        <span className="flex items-center gap-1">
          <span className="size-2.5 rounded-[3px] border border-accent-strong" /> {t('Today')}
        </span>
      </div>

      <p className="mt-3 text-xs leading-5 text-ink-500">
        {t('One streak for helping and games: help someone or win a daily game each day. From day')}{' '}
        {DAILY_FROM}{t(', every day you help earns +1 Shabash point.')} {WEEKLY_DAYS} {t('helping days in a week = +2.')}
      </p>
    </section>
  )
}
