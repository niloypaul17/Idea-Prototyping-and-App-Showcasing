// A row that slides left to show its buttons (archive, mute, delete). The "…" button does the same, so it also
// works with a mouse, a keyboard and for people who don't know the gesture.
import { useRef, useState, type ReactNode } from 'react'
import { MoreHorizontal, type LucideIcon } from 'lucide-react'
import { t } from '../lib/i18n'
import './motion.css'

const W = 84 // width of one button

export function SwipeRow({ label, actions, children }: { label: string; actions: { label: string; icon: LucideIcon; run: (row: HTMLElement) => void; danger?: boolean }[]; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const [drag, setDrag] = useState<number | null>(null)
  const from = useRef<{ x: number; y: number; moved: boolean } | null>(null)
  const full = actions.length * W
  const shift = drag ?? (open ? full : 0)
  const row = useRef<HTMLDivElement>(null)

  const end = () => {
    if (drag !== null) setOpen(drag > full / 3)
    setDrag(null)
    // the tap that ends the swipe must not open the row
    window.setTimeout(() => (from.current = null), 0)
  }
  return (
    <div ref={row} data-row className={`swipe ${drag === null ? '' : 'is-dragging'}`}>
      <div
        className="swipe-front"
        style={{ transform: `translateX(${-shift}px)` }}
        onPointerDown={(e) => {
          if (e.pointerType !== 'mouse') from.current = { x: e.clientX + shift, y: e.clientY, moved: false }
        }}
        onPointerMove={(e) => {
          const f = from.current
          if (!f) return
          const dx = f.x - e.clientX
          if (!f.moved && Math.abs(dx - shift) < 10) return
          if (!f.moved) e.currentTarget.setPointerCapture(e.pointerId)
          f.moved = true
          setDrag(Math.max(0, Math.min(full + 16, dx)))
        }}
        onPointerUp={end}
        onPointerCancel={end}
        onClickCapture={(e) => {
          if (from.current?.moved) (e.preventDefault(), e.stopPropagation())
        }}
      >
        <div className="min-w-0 flex-1">{children}</div>
        <button type="button" className="swipe-more" aria-expanded={open} aria-label={t('More for {name}', { name: label })} onClick={() => setOpen(!open)}>
          <MoreHorizontal size={20} aria-hidden />
        </button>
      </div>
      <div className="swipe-actions" style={{ width: shift }} inert={!open}>
        {actions.map(({ label: text, icon: Icon, run, danger }) => (
          <button key={text} type="button" className={danger ? 'is-danger' : ''} style={{ width: W }} onClick={() => (setOpen(false), run(row.current!))}>
            <Icon size={19} aria-hidden />
            {text}
          </button>
        ))}
      </div>
    </div>
  )
}
