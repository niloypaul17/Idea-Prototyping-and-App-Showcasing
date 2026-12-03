// Helping streak, shown first on Nearby (StreakCard) and as a small chip in the top bar /
// sidebar (StreakChip). Rules (paid by the database, see src/lib/streak.ts):
//   3 days in a row -> +1 credit each day you keep it going; 5 helping days in a week -> +2.
import { Link } from 'react-router'
import { Flame } from 'lucide-react'
import { useStreak } from '../hooks/useStreak'
import { DAILY_FROM, WEEKLY_DAYS } from '../lib/streak'

const DAY_LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']

export function StreakCard() {
  const s = useStreak()
  if (!s) return <div className="glass-lite h-[124px] rounded-[20px]" aria-hidden />

  const daily = s.dailyBonusNow
    ? '+1 streak bonus earned today.'
    : s.helpedToday
      ? `Help ${DAILY_FROM - s.streak} more ${DAILY_FROM - s.streak === 1 ? 'day' : 'days'} in a row to earn +1 a day.`
      : s.streak > 0
        ? `Help someone today to keep your ${s.streak}-day streak.`
        : `Help someone today to start a streak. ${DAILY_FROM} days in a row = +1 credit a day.`
  const weekly =
    s.daysToWeekly === 0
      ? 'Weekly +2 bonus earned.'
      : `${s.daysToWeekly} more helping ${s.daysToWeekly === 1 ? 'day' : 'days'} this week = +2 bonus.`

  return (
    <Link
      to="/wallet"
      className="glass-lite flex items-center gap-4 rounded-[20px] p-4 transition-transform active:scale-[0.99]"
      aria-label={`Helping streak: ${s.streak} days. ${daily} ${weekly}`}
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
          {s.streak}-day streak
        </p>
        <ol className="mt-2 flex gap-1.5" aria-hidden>
          {s.week.map((d, i) => (
            <li
              key={d.date}
              className={`flex size-6 items-center justify-center rounded-full text-[11px] font-medium ${
                d.helped
                  ? 'bg-accent text-white'
                  : d.isToday
                    ? 'border border-accent text-accent-strong'
                    : 'bg-ink-100 text-ink-500'
              }`}
            >
              {DAY_LETTERS[i]}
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
    <div className="relative size-16 shrink-0" aria-hidden>
      <svg viewBox="0 0 64 64" className="size-16 -rotate-90">
        <circle cx="32" cy="32" r={r} fill="none" strokeWidth="6" className="stroke-ink-100" />
        <circle
          cx="32"
          cy="32"
          r={r}
          fill="none"
          strokeWidth="6"
          strokeLinecap="round"
          className="stroke-accent transition-[stroke-dashoffset] duration-700 ease-out"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - done)}
        />
      </svg>
      <span className="absolute inset-0 flex flex-col items-center justify-center leading-none">
        <span className="font-mono text-[17px] font-semibold tabular-nums text-ink-950">
          {Math.min(count, WEEKLY_DAYS)}/{WEEKLY_DAYS}
        </span>
        <span className="mt-0.5 text-[9px] text-ink-500">this week</span>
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
      className={`flex h-8 items-center gap-1 rounded-full bg-ink-100/70 px-2.5 text-[13px] font-semibold tabular-nums text-ink-950 ${className}`}
      aria-label={`Helping streak: ${s.streak} days in a row`}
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
