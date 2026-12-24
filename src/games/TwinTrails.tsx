// Twin Trails screen: 12 cards face down. Tap two; if they are the same trip at the same time they stay
// up (Route Twins), otherwise they turn back. Find all six pairs in as few turns as you can.
// Rules: twin-trails.ts.
import { useEffect, useRef, useState } from 'react'
import { Bike, Bus, Car, Footprints, Users } from 'lucide-react'
import type { TrailsPuzzle } from '../../supabase/functions/_shared/games/twin-trails.ts'
import type { ScreenProps } from './types'
import { t as tr } from '../lib/i18n'

const MODE_ICON = { walk: Footprints, bus: Bus, rickshaw: Bike, CNG: Car } as const

export default function TwinTrails({ puzzle, onDone, color, busy }: ScreenProps<TrailsPuzzle, number[]>) {
  const [flips, setFlips] = useState<number[]>([])
  const [open, setOpen] = useState<number[]>([]) // cards face up this turn (0, 1 or 2)
  const [matched, setMatched] = useState<Set<number>>(new Set())
  const done = matched.size === puzzle.cards.length

  // two different cards up that are not twins: turn them back after a moment
  useEffect(() => {
    if (open.length < 2) return
    const t = window.setTimeout(() => setOpen([]), 850)
    return () => window.clearTimeout(t)
  }, [open])

  // all twins found: send the flips once, a moment later (refs, so a re-render never sends them again)
  const sent = useRef(false)
  const latest = useRef({ onDone, flips })
  useEffect(() => {
    latest.current = { onDone, flips }
  })
  useEffect(() => {
    if (!done || sent.current) return
    const t = window.setTimeout(() => {
      sent.current = true
      latest.current.onDone(latest.current.flips)
    }, 600)
    return () => window.clearTimeout(t)
  }, [done])

  function tap(i: number) {
    if (busy || done || open.length >= 2 || open.includes(i) || matched.has(i)) return
    setFlips((f) => [...f, i])
    const first = open[0]
    if (first !== undefined && puzzle.cards[first].pair === puzzle.cards[i].pair) {
      setMatched((m) => new Set([...m, first, i])) // twins stay face up
      setOpen([])
    } else setOpen([...open, i])
  }

  const turns = Math.floor(flips.length / 2)
  return (
    <div>
      <div className="flex items-center justify-between text-[15px] text-ink-700">
        <span>
          {tr('Pairs')} <span className="tabular-nums font-medium text-ink-950">{matched.size / 2}/6</span>
        </span>
        <span>
          {tr('Turns')} <span className="tabular-nums font-medium text-ink-950">{turns}</span>
        </span>
      </div>
      <ul className="mt-3 grid grid-cols-4 gap-2 lg:grid-cols-6 lg:gap-3">
        {puzzle.cards.map((c, i) => {
          const up = open.includes(i) || matched.has(i)
          const Mode = MODE_ICON[c.mode as keyof typeof MODE_ICON] ?? Footprints
          return (
            <li key={i} className="aspect-[4/5] [perspective:700px]">
              <button
                type="button"
                onClick={() => tap(i)}
                aria-label={up ? tr('{from} to {to}, {time}, {mode}', { from: c.from, to: c.to, time: c.time, mode: c.mode }) : tr('Card {v1}, face down', { v1: i + 1 })}
                className="relative size-full transition-transform duration-300 [transform-style:preserve-3d]"
                style={{ transform: up ? 'rotateY(180deg)' : 'none' }}
              >
                {/* back */}
                <span
                  className="absolute inset-0 flex items-center justify-center rounded-[12px] text-white [backface-visibility:hidden]"
                  style={{ background: color }}
                >
                  <Users size={22} strokeWidth={1.5} className="opacity-80" />
                </span>
                {/* face */}
                <span
                  className={`absolute inset-0 flex flex-col justify-between rounded-[12px] border p-1.5 text-left [backface-visibility:hidden] [transform:rotateY(180deg)] ${
                    matched.has(i) ? 'border-accent-strong bg-accent-tint' : 'border-ink-900/10 bg-surface'
                  }`}
                >
                  <Mode size={14} strokeWidth={1.75} className="text-ink-500" />
                  <span className="text-[13px] font-semibold leading-3 text-ink-950">
                    {c.from}
                    <span className="block font-normal text-ink-500">{tr('to')} {c.to}</span>
                  </span>
                  <span className="text-[13px] font-medium tabular-nums text-ink-950">{c.time}</span>
                </span>
              </button>
            </li>
          )
        })}
      </ul>
      <p className="mt-3 text-[13px] leading-5 text-ink-500">
        {tr('Twins make the same trip at the same time. Watch out: some trips match the places but not the time.')}
      </p>
    </div>
  )
}
