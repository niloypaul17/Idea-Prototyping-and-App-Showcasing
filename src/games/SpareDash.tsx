// Spare Minutes Dash screen: a small street grid with you at the bus stop in the middle. Tap tasks in the
// order you will do them; the route and the minutes it takes (walk there, do it, walk back) update as you
// go. Tap the last task again to undo. Send the plan when it fits (rules: spare-dash.ts).
import { useState } from 'react'
import { Bus, Heart, Undo2 } from 'lucide-react'
import { Button } from '../components/ui'
import { planMinutes, type SparePuzzle } from '../../supabase/functions/_shared/games/spare-dash.ts'
import type { ScreenProps } from './types'
import { t as tr } from '../lib/i18n'

const R = 4 // the grid runs from -4 to 4 blocks
const cell = (v: number) => ((v + R) / (2 * R)) * 84 + 8 // block -> % of the board, with a margin

export default function SpareDash({ puzzle, onDone, color, busy }: ScreenProps<SparePuzzle, number[]>) {
  const [order, setOrder] = useState<number[]>([])
  const used = planMinutes(puzzle, order)
  const left = puzzle.minutes - used
  const help = order.reduce((s, id) => s + puzzle.tasks[id].value, 0)

  function tap(id: number) {
    if (busy) return
    if (order[order.length - 1] === id) return setOrder(order.slice(0, -1)) // undo the last one
    if (order.includes(id)) return
    if (planMinutes(puzzle, [...order, id]) > puzzle.minutes) return // would not fit
    setOrder([...order, id])
  }

  // the route: stop -> tasks in order -> stop
  const route = [{ x: 0, y: 0 }, ...order.map((id) => puzzle.tasks[id]), { x: 0, y: 0 }]
  const points = route.map((p) => `${cell(p.x)},${cell(p.y)}`).join(' ')

  return (
    <div>
      <div className="grid grid-cols-2 gap-2">
        <div className="glass-lite rounded-[14px] px-3 py-2">
          <p className="text-[13px] text-ink-500">{tr('Minutes left')}</p>
          <p className={`text-[22px] font-medium tabular-nums ${left <= 2 ? 'text-urgent' : 'text-ink-950'}`}>
            {left}
            <span className="text-[14px] text-ink-500">/{puzzle.minutes}</span>
          </p>
        </div>
        <div className="glass-lite rounded-[14px] px-3 py-2">
          <p className="text-[13px] text-ink-500">{tr('Help done')}</p>
          <p className="flex items-center gap-1 text-[22px] font-medium tabular-nums text-ink-950">
            {help} <Heart size={16} strokeWidth={2} style={{ color }} />
          </p>
        </div>
      </div>

      {/* computers: the board beside the list of tasks */}
      <div className="mt-3 lg:grid lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start lg:gap-6">
        {/* the board: plain divs on a square, with an SVG line for the route */}
        <div
          data-scope="light"
          className="relative aspect-square w-full lg:mx-auto lg:max-w-[calc(100dvh-260px)] overflow-hidden rounded-2xl border border-ink-900/10"
          style={{
            backgroundColor: '#f6f4ee',
            backgroundImage:
              'linear-gradient(rgb(27 26 23 / 0.07) 1px, transparent 1px), linear-gradient(90deg, rgb(27 26 23 / 0.07) 1px, transparent 1px)',
            backgroundSize: `${84 / (2 * R)}% ${84 / (2 * R)}%`,
            backgroundPosition: '8% 8%',
          }}
        >
          <svg viewBox="0 0 100 100" className="absolute inset-0 size-full" aria-hidden>
            {order.length > 0 && (
              <polyline points={points} fill="none" stroke={color} strokeWidth={1.2} strokeDasharray="2.5 1.8" strokeLinejoin="round" />
            )}
          </svg>
          <span
            className="absolute flex size-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-ink-900 text-paper shadow-md"
            style={{ left: `${cell(0)}%`, top: `${cell(0)}%` }}
            aria-label={tr('Bus stop, you start and end here')}
          >
            <Bus size={16} strokeWidth={1.75} />
          </span>
          {puzzle.tasks.map((t) => {
            const k = order.indexOf(t.id)
            const fits = k >= 0 || planMinutes(puzzle, [...order, t.id]) <= puzzle.minutes
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => tap(t.id)}
                aria-label={tr('{title}: {minutes} minutes, help {value}{v4}', { title: tr(t.title), minutes: t.minutes, value: t.value, v4: k >= 0 ? tr(', stop {v1}', { v1: k + 1 }) : '' })}
                className={`absolute flex size-[calc(min(36px,9.5vw))] -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center rounded-[8px] border-2 text-[13px] font-semibold leading-[12px] shadow-sm transition-transform active:scale-95 ${
                  k >= 0 ? 'text-white' : fits ? 'bg-surface text-ink-950' : 'bg-surface/60 text-ink-300'
                }`}
                style={{
                  left: `${cell(t.x)}%`,
                  top: `${cell(t.y)}%`,
                  borderColor: k >= 0 || fits ? color : 'rgb(27 26 23 / 0.12)',
                  background: k >= 0 ? color : undefined,
                }}
              >
                <span className="text-[13px] leading-4">{k >= 0 ? k + 1 : t.value}</span>
                <span className="font-normal opacity-80">{t.minutes}m</span>
              </button>
            )
          })}
        </div>

        <div className="mt-3 lg:mt-0">
          <ul className="space-y-1">
            {puzzle.tasks.map((t) => {
              const k = order.indexOf(t.id)
              return (
                <li key={t.id} className="flex items-center gap-2 text-[13px] leading-5 text-ink-700">
                  <span
                    className="flex size-6 shrink-0 items-center justify-center rounded-[8px] text-[13px] font-semibold"
                    style={k >= 0 ? { background: color, color: '#fff' } : { background: 'rgb(27 26 23 / 0.06)' }}
                  >
                    {k >= 0 ? k + 1 : ''}
                  </span>
                  <span className="min-w-0 flex-1 truncate">{tr(t.title)}</span>
                  <span className="shrink-0 tabular-nums text-ink-500">
                    {t.minutes}m · +{t.value}
                  </span>
                </li>
              )
            })}
          </ul>

          <div className="mt-4 grid grid-cols-[auto_1fr] gap-2">
            <Button kind="secondary" onClick={() => setOrder(order.slice(0, -1))} disabled={!order.length || busy} aria-label={tr('Undo the last task')}>
              <Undo2 size={18} strokeWidth={1.75} />
            </Button>
            <Button onClick={() => onDone(order)} disabled={!order.length} busy={busy}>
              {tr('Done:')} {help} {tr('help in')} {used} {tr('min')}
            </Button>
          </div>
          <p className="mt-2 text-[13px] leading-5 text-ink-500">
            {tr('The number on a task is its help; the small number its minutes. Walking 1 block takes 1 minute, and you must be back at the stop in time.')}
          </p>
        </div>
      </div>
    </div>
  )
}
