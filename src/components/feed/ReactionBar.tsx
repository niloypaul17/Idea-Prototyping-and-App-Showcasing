// The row of reactions. Three ways to choose, like people know it from other apps:
//   - hold Like, slide the finger over the faces (the one under it grows and moves), let go on one;
//   - press on the row itself and slide;
//   - tap one, or use the keyboard.
// Sizes are written straight to the faces while the finger moves, so React does not draw the post again each time.
import { useEffect, useRef } from 'react'
import { REACTIONS, type ReactionKind } from '../../lib/feed'
import { lens } from '../../lib/lens'
import { t } from '../../lib/i18n'
import { ReactionFace } from './ReactionFace'
import './reactions.css'

export function ReactionBar({ mine, held = false, onPick, onClose, className = '' }: {
  mine?: string | null
  /** opened by a finger that is still down on the button */
  held?: boolean
  onPick: (kind: ReactionKind) => void
  onClose?: () => void
  className?: string
}) {
  const row = useRef<HTMLDivElement>(null)
  const act = useRef({ onPick, onClose })
  useEffect(() => {
    act.current = { onPick, onClose }
  })

  useEffect(() => {
    const el = row.current
    if (!el) return
    const faces = [...el.children] as HTMLElement[]
    let down = held // a finger or the mouse button is down
    let from: { x: number; y: number } | null = null // where it was first seen: a still finger chooses nothing
    let at = -1
    let done = false

    const show = (x: number | null) => {
      const w = el.clientWidth / faces.length
      const next = x === null ? -1 : Math.min(faces.length - 1, Math.max(0, Math.floor(x / w)))
      lens(x, faces.length, w).forEach((f, i) => {
        faces[i].style.setProperty('--s', f.scale.toFixed(3))
        faces[i].style.setProperty('--x', `${f.move.toFixed(1)}px`)
        faces[i].toggleAttribute('data-on', i === next)
      })
      el.toggleAttribute('data-sliding', x !== null)
      if (next !== at && next >= 0 && down) navigator.vibrate?.(6)
      at = next
    }
    const move = (e: PointerEvent) => {
      if (!down && e.pointerType === 'touch') return
      from ??= { x: e.clientX, y: e.clientY }
      if (down && at < 0 && Math.hypot(e.clientX - from.x, e.clientY - from.y) < 8) return
      const r = el.getBoundingClientRect()
      // room above and below, because the finger itself hides what it is on; a mouse must be on the row
      const [over, under] = down ? [90, 80] : [16, 4]
      const inside = e.clientX > r.left - 24 && e.clientX < r.right + 24 && e.clientY > r.top - over && e.clientY < r.bottom + under
      show(inside ? Math.min(r.width - 1, Math.max(0, e.clientX - r.left)) : null)
    }
    const press = (e: PointerEvent) => {
      if (el.contains(e.target as Node)) {
        down = true
        from = null
        show(Math.max(0, e.clientX - el.getBoundingClientRect().left))
      } else if (!(e.target as Element).closest('[data-reacts]')) act.current.onClose?.()
    }
    const up = () => {
      if (!down) return
      down = false
      if (at < 0) return void (from = null) // let go without choosing: the row stays, to tap one
      done = true
      act.current.onPick(REACTIONS[at].kind)
    }
    const stop = () => {
      down = false
      show(null)
    }
    // a click without a press before it: keyboard and screen readers
    const click = (e: MouseEvent) => {
      const i = faces.findIndex((f) => f.contains(e.target as Node))
      if (!done && i >= 0) act.current.onPick(REACTIONS[i].kind)
    }
    const key = (e: KeyboardEvent) => e.key === 'Escape' && act.current.onClose?.()
    const still = (e: TouchEvent) => down && e.preventDefault() // sliding must not scroll the page
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerdown', press)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', stop)
    window.addEventListener('keydown', key)
    el.addEventListener('click', click)
    el.addEventListener('touchmove', still, { passive: false })
    return () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerdown', press)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', stop)
      window.removeEventListener('keydown', key)
      el.removeEventListener('click', click)
      el.removeEventListener('touchmove', still)
    }
  }, [held])

  return (
    <div ref={row} role="group" aria-label={t('Reactions')} className={`rx-bar ${className}`}>
      {REACTIONS.map((r, i) => (
        <button key={r.kind} type="button" aria-label={t(r.label)} aria-pressed={mine === r.kind} style={{ ['--i' as string]: i }}>
          <span className="rx-tip" aria-hidden>{t(r.label)}</span>
          <ReactionFace kind={r.kind} size={34} />
          <span className="rx-word" aria-hidden>{t(r.label)}</span>
        </button>
      ))}
    </div>
  )
}

/** What flies out of the button when a reaction is given; each one has its own shapes and its own way to move (reactions.css). */
const HEART = 'M10 17C3.500 12.500 2 9.500 2.700 6.800 3.600 3.600 7.900 2.900 10 6.200c2.100-3.300 6.400-2.600 7.300.6.700 2.700-.8 5.700-7.300 10.200Z'
const PIECE: Record<ReactionKind, React.ReactNode> = {
  like: <path d="M3 9h3v8H3.800a.8.800 0 0 1-.8-.8ZM7 9l3-6c1.800 0 2.500 1.300 2.100 2.700L11.500 8h4c1.100 0 1.900 1 1.700 2.100l-1.100 5.200c-.2 1-1 1.700-2 1.700H7Z" fill="#0f8178" />,
  love: <path d={HEART} fill="#e8452f" />,
  care: <path d={HEART} fill="#f2789f" />,
  haha: <path d="M2 7h16a8 8 0 0 1-16 0Z" fill="#f09a1a" />,
  wow: <path d="m10 1 2.300 6.700L19 10l-6.700 2.300L10 19l-2.300-6.700L1 10l6.700-2.300Z" fill="#f5a01d" />,
  sad: <path d="M10 2c4.500 5.500 6 8 6 10.500a6 6 0 0 1-12 0C4 10 5.500 7.500 10 2Z" fill="#2b8fd0" />,
  angry: <path d="M10 1c1 4 5.500 6 5.500 11a5.500 5.500 0 0 1-11 0c0-2.500 1.300-3.500 2-5.500 1.500 1 2 2 2 3C10 7.500 10.500 4.500 10 1Z" fill="#e2502f" />,
}
export function ReactionBurst({ kind }: { kind: ReactionKind }) {
  return (
    <span className={`rx-burst rx-${kind}`} aria-hidden>
      {[0, 1, 2, 3, 4, 5, 6].map((n) => (
        <svg key={n} viewBox="0 0 20 20" width={n % 2 ? 13 : 17} height={n % 2 ? 13 : 17} style={{ ['--n' as string]: n - 3, ['--a' as string]: `${n * 51.4}deg`, ['--d' as string]: `${((n * 3) % 7) * 28}ms` }}>
          {PIECE[kind]}
        </svg>
      ))}
    </span>
  )
}
