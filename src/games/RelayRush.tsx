// Relay Rush screen: a small city map with each rider's route drawn in their colour, and their timetable
// below. Pick riders in the order the parcel should go with them (up to 4), then send it. A hand-over only
// works where the next rider passes AFTER the parcel gets there: read the times. Rules: relay-rush.ts.
import { useState } from 'react'
import { MapPin, Package, Undo2 } from 'lucide-react'
import { Button } from '../components/ui'
import type { RushPuzzle } from '../../supabase/functions/_shared/games/relay-rush.ts'
import type { ScreenProps } from './types'
import { t } from '../lib/i18n'

const RIDER_COLORS = ['#0b6b66', '#0f766e', '#b3601a', '#0a7bbd', '#c2367a', '#3f4a8a']
const MAX = 4

export default function RelayRush({ puzzle, onDone, busy }: ScreenProps<RushPuzzle, number[]>) {
  const [chain, setChain] = useState<number[]>([])
  const place = (id: number) => puzzle.places[id]
  const from = place(puzzle.from)
  const to = place(puzzle.to)

  function toggle(id: number) {
    if (busy) return
    if (chain[chain.length - 1] === id) setChain(chain.slice(0, -1))
    else if (!chain.includes(id) && chain.length < MAX) setChain([...chain, id])
  }

  return (
    <div>
      <p className="text-[15px] leading-6 text-ink-700">
        {t('Get the parcel from')} <span className="font-semibold text-ink-950">{from.name}</span> {t('to')}{' '}
        <span className="font-semibold text-ink-950">{to.name}</span> {t('with as few riders as you can. It is ready at minute 0.')}
      </p>

      {/* computers: the map beside the riders */}
      <div className="mt-3 lg:grid lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start lg:gap-6">
        {/* the little map stays light in dark mode too, so the place names keep their contrast */}
        <div data-scope="light" className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl border border-ink-900/10 bg-[#eef3ee]">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full" aria-hidden>
            {puzzle.riders.map((r) => {
              const k = chain.indexOf(r.id)
              const on = k >= 0
              return (
                <polyline
                  key={r.id}
                  points={r.path.map((p) => `${place(p).x},${place(p).y}`).join(' ')}
                  fill="none"
                  stroke={RIDER_COLORS[r.id]}
                  strokeOpacity={chain.length && !on ? 0.25 : 0.85}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeDasharray={on ? undefined : '3 2'}
                  vectorEffect="non-scaling-stroke"
                  strokeWidth={on ? 5 : 2.5}
                />
              )
            })}
          </svg>
          {puzzle.places.map((p) => {
            const end = p.id === puzzle.from || p.id === puzzle.to
            return (
              <span
                key={p.id}
                className="absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center"
                style={{ left: `${p.x}%`, top: `${p.y}%` }}
              >
                <span
                  className={`flex items-center justify-center rounded-full border-2 border-white shadow ${
                    end ? 'size-7 bg-ink-900 text-paper' : 'size-3 bg-ink-700'
                  }`}
                >
                  {p.id === puzzle.from && <Package size={14} strokeWidth={2} />}
                  {p.id === puzzle.to && <MapPin size={14} strokeWidth={2} />}
                </span>
                <span className="mt-0.5 whitespace-nowrap rounded bg-white/85 px-1 text-[13px] font-medium leading-4 text-ink-900">
                  {p.name}
                </span>
              </span>
            )
          })}
        </div>

        <div className="mt-4 lg:mt-0">
          <p className="text-[13px] font-medium text-ink-500">{t('Riders today, tap in order')}</p>
          <ul className="mt-1.5 space-y-2">
            {puzzle.riders.map((r) => {
              const k = chain.indexOf(r.id)
              const c = RIDER_COLORS[r.id]
              return (
                <li key={r.id}>
                  <button
                    type="button"
                    onClick={() => toggle(r.id)}
                    aria-pressed={k >= 0}
                    className={`flex w-full items-start gap-3 rounded-[16px] border-2 p-2.5 text-left transition-colors ${
                      k >= 0 ? 'bg-surface' : 'border-transparent glass-lite'
                    }`}
                    style={k >= 0 ? { borderColor: c } : undefined}
                  >
                    <span
                      className="flex size-8 shrink-0 items-center justify-center rounded-full text-[13px] font-semibold text-white"
                      style={{ background: c }}
                    >
                      {k >= 0 ? k + 1 : r.name[0]}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[15px] font-semibold leading-5 text-ink-950">{r.name}</span>
                      <span className="mt-0.5 flex flex-wrap items-center gap-x-1 text-[13px] leading-5 text-ink-700">
                        {r.path.map((p, i) => (
                          <span key={i} className="whitespace-nowrap">
                            {i > 0 && <span className="text-ink-300">→ </span>}
                            {place(p).name} <span className="tabular-nums text-ink-500">{r.times[i]}′</span>
                          </span>
                        ))}
                      </span>
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>

          <div className="mt-4 grid grid-cols-[auto_1fr] gap-2">
            <Button kind="secondary" onClick={() => setChain(chain.slice(0, -1))} disabled={!chain.length || busy} aria-label={t('Remove the last rider')}>
              <Undo2 size={18} strokeWidth={1.75} />
            </Button>
            <Button onClick={() => onDone(chain)} disabled={!chain.length} busy={busy}>
              {t('Send the parcel')}{chain.length ? ` (${chain.length} ${chain.length === 1 ? 'rider' : 'riders'})` : ''}
            </Button>
          </div>
          <p className="mt-2 text-[13px] leading-5 text-ink-500">
            {t('The number after a place is the minute the rider is there. The next rider must pass the hand-over place at the same minute or later.')}
          </p>
        </div>
      </div>
    </div>
  )
}
