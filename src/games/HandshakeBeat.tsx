// Handshake Beat screen: two hands swing in from the sides and meet in the middle on every beat, a little
// faster each time. Tap (or press Space) the moment they meet. 20 beats; the tap times go to GamePlay.
// The hands move with requestAnimationFrame and a CSS transform, so React does not re-render every frame.
// Rules: handshake-beat.ts.
import { useCallback, useEffect, useRef, useState } from 'react'
import { Hand } from 'lucide-react'
import { Button } from '../components/ui'
import { GOOD_MS, PERFECT_MS, type BeatPuzzle } from '../../supabase/functions/_shared/games/handshake-beat.ts'
import type { ScreenProps } from './types'
import { t as tr } from '../lib/i18n'

const MAX_TAPS = 40
type Mark = { text: string; tone: 'perfect' | 'good' | 'miss'; n: number }

export default function HandshakeBeat({ puzzle, onDone, color, busy, onStart }: ScreenProps<BeatPuzzle, number[]>) {
  const [starting, setStarting] = useState(false)
  const [startError, setStartError] = useState<string | null>(null)
  const [phase, setPhase] = useState<'ready' | 'playing' | 'over'>('ready')
  const [mark, setMark] = useState<Mark | null>(null)
  const [hits, setHits] = useState(0)
  const start = useRef(0)
  const taps = useRef<number[]>([])
  const used = useRef(new Set<number>()) // beats already hit, so a beat counts once on screen
  const left = useRef<HTMLSpanElement>(null)
  const right = useRef<HTMLSpanElement>(null)
  const flash = useRef<HTMLSpanElement>(null)
  const stage = useRef<HTMLButtonElement>(null)

  // hands: apart right after a beat, together at the next one
  useEffect(() => {
    if (phase !== 'playing') return
    let raf = 0
    const frame = () => {
      const now = performance.now() - start.current
      if (now > puzzle.endMs) {
        setPhase('over')
        return
      }
      const next = puzzle.beats.findIndex((b) => b >= now)
      const last = puzzle.beats[puzzle.beats.length - 1]
      const prev = next <= 0 ? 0 : puzzle.beats[next - 1]
      // after the last beat there is nothing to meet: the hands stay apart and the flash fades out
      const target = next < 0 ? last : puzzle.beats[next]
      const t = next < 0 ? 0 : Math.min(1, Math.max(0, (now - prev) / Math.max(1, target - prev)))
      const half = (stage.current?.clientWidth ?? 360) / 2 - 44 // px from the middle to the edge
      const gap = (1 - t * t) * half + 30 // closing faster near the beat; 30 px apart = palms touching
      if (left.current) left.current.style.transform = `translateX(${-gap}px) rotate(${-20 + 20 * t}deg)`
      if (right.current) right.current.style.transform = `translateX(${gap}px) scaleX(-1) rotate(${-20 + 20 * t}deg)`
      if (flash.current) flash.current.style.opacity = String(Math.max(0, 1 - Math.abs(now - target) / 120))
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [phase, puzzle])

  const tap = useCallback(() => {
    if (phase !== 'playing' || taps.current.length >= MAX_TAPS) return
    const at = Math.round(performance.now() - start.current)
    if (at > puzzle.endMs) return // the round is over; a late tap would make the answer invalid
    const last = taps.current[taps.current.length - 1] ?? 0
    taps.current.push(Math.max(at, last))
    // nearest beat not yet hit, for the on-screen mark only (the server scores the real thing)
    let best = -1
    let d = Infinity
    puzzle.beats.forEach((b, i) => {
      if (!used.current.has(i) && Math.abs(b - at) < d) {
        d = Math.abs(b - at)
        best = i
      }
    })
    const n = Date.now()
    if (best >= 0 && d <= GOOD_MS) {
      used.current.add(best)
      setHits((h) => h + 1)
      setMark(d <= PERFECT_MS ? { text: 'Perfect', tone: 'perfect', n } : { text: 'Good', tone: 'good', n })
    } else setMark({ text: 'Miss', tone: 'miss', n })
  }, [phase, puzzle])

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.code === 'Space' && phase === 'playing') {
        e.preventDefault()
        tap()
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [phase, tap])

  async function begin() {
    // a scored play: the server notes the start time first (a play can't come back faster than the song)
    if (onStart) {
      setStarting(true)
      setStartError(null)
      try {
        await onStart()
      } catch (e) {
        setStartError(e instanceof Error ? e.message : 'Could not start. Try again.')
        return
      } finally {
        setStarting(false)
      }
    }
    taps.current = []
    used.current = new Set()
    setHits(0)
    setMark(null)
    start.current = performance.now()
    setPhase('playing')
  }

  const toneClass = { perfect: 'text-accent-strong', good: 'text-caution', miss: 'text-urgent' }
  return (
    <div>
      <div className="flex items-center justify-between text-[15px] text-ink-700">
        <span>
          {tr('Hits')} <span className="tabular-nums font-medium text-ink-950">{hits}</span>
          <span className="text-ink-500">/{puzzle.beats.length}</span>
        </span>
        <span className="text-[13px] text-ink-500">{tr('14 hits to win')}</span>
      </div>

      <button
        ref={stage}
        type="button"
        onPointerDown={(e) => {
          e.preventDefault()
          tap()
        }}
        disabled={phase !== 'playing'}
        aria-label={tr('Tap when the hands meet')}
        data-scope="light" // a light stage in both modes, so its hint text keeps its contrast
        className="relative mt-3 flex h-[44dvh] min-h-64 w-full touch-manipulation select-none items-center justify-center overflow-hidden rounded-[24px] disabled:cursor-default"
        style={{ background: `radial-gradient(circle at 50% 50%, ${color}22, transparent 65%), #f7f1f4` }}
      >
        <span
          ref={flash}
          className="pointer-events-none absolute size-40 rounded-full opacity-0"
          style={{ background: `radial-gradient(circle, ${color}55, transparent 70%)` }}
        />
        <span ref={left} className="absolute will-change-transform" style={{ transform: 'translateX(-130px)' }}>
          <Hand size={72} strokeWidth={1.5} style={{ color }} className="rotate-90" />
        </span>
        <span ref={right} className="absolute will-change-transform" style={{ transform: 'translateX(130px) scaleX(-1)' }}>
          <Hand size={72} strokeWidth={1.5} style={{ color: '#0f766e' }} className="rotate-90" />
        </span>
        {mark && (
          <span key={mark.n} className={`game-result-pop absolute top-6 text-[22px] font-semibold ${toneClass[mark.tone]}`} role="status">
            {mark.text}
          </span>
        )}
        {phase === 'ready' && (
          <span className="absolute bottom-5 text-[15px] text-ink-700">{tr('Tap anywhere here when the hands meet')}</span>
        )}
      </button>

      {phase === 'ready' && (
        <>
          {startError && <p className="mt-3 text-[15px] text-urgent" role="alert">{startError}</p>}
          <Button className="mt-4 w-full" onClick={() => void begin()} busy={starting}>
            {tr('Start')}
          </Button>
        </>
      )}
      {phase === 'over' && (
        <Button className="mt-4 w-full" onClick={() => onDone([...taps.current])} busy={busy}>
          {tr('See my score')}
        </Button>
      )}
      <p className="mt-2 text-[13px] leading-5 text-ink-500">
        {tr('Within')} {PERFECT_MS} {tr('ms is perfect, within')} {GOOD_MS} {tr('ms is good. Sound off is fine: watch the hands.')}
      </p>
    </div>
  )
}
