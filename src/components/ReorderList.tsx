// A list whose items can be dragged into another order by the grip on the right. The other rows slide out of
// the way while you drag; the new order is given to onOrder when you let go. Tapping the grip shows "up" and
// "down" buttons, and the arrow keys work on it too, so nobody has to know how to drag.
// shortcut: the page does not scroll by itself while dragging; the arrows cover very long lists.
import { useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { ArrowDown, ArrowUp, GripVertical } from 'lucide-react'
import { moved } from '../lib/events'
import { t as tr } from '../lib/i18n'
import './motion.css'

export function ReorderList<T extends { id: string }>({
  items,
  onOrder,
  nameOf,
  children,
  className = '',
  fixed = false,
}: {
  items: T[]
  onOrder: (ids: string[]) => void
  nameOf: (item: T) => string
  children: (item: T, index: number) => ReactNode
  className?: string
  /** no grips: the order cannot be changed (one item, or no right to) */
  fixed?: boolean
}) {
  const base = items.map((i) => i.id).join()
  // the order I just made, shown until the saved list comes back (then `base` is different)
  const [mine, setMine] = useState<{ base: string; ids: string[] } | null>(null)
  const list = mine?.base === base ? mine.ids.map((id) => items.find((i) => i.id === id)!) : items
  const [arrows, setArrows] = useState('')
  const [said, setSaid] = useState('')
  const ul = useRef<HTMLUListElement>(null)
  const dragged = useRef(false)

  function save(from: number, to: number) {
    if (from === to || to < 0 || to >= list.length) return
    const ids = moved(list.map((i) => i.id), from, to)
    setMine({ base, ids })
    setSaid(tr('{name}: now number {n}', { name: nameOf(list[from]), n: to + 1 }))
    onOrder(ids)
    // the row moved in the page, which can drop the focus
    requestAnimationFrame(() => ul.current?.querySelector<HTMLElement>(`[data-grip="${ids[to]}"]`)?.focus({ preventScroll: true }))
  }

  function grab(e: PointerEvent, from: number) {
    dragged.current = false
    if (e.button !== 0 || !ul.current) return
    const rows = [...ul.current.children] as HTMLElement[]
    const boxes = rows.map((r) => r.getBoundingClientRect())
    const y0 = e.clientY
    const mids = boxes.map((b) => b.top + b.height / 2)
    const gap = boxes.length > 1 ? boxes[1].top - boxes[0].bottom : 0
    let to = from
    const move = (ev: globalThis.PointerEvent) => {
      const dy = ev.clientY - y0
      if (!dragged.current && Math.abs(dy) < 5) return
      dragged.current = true
      ul.current?.classList.add('is-dragging')
      rows[from].classList.add('is-lifted')
      rows[from].style.transform = `translateY(${dy}px)`
      const at = mids[from] + dy
      to = from
      rows.forEach((r, i) => {
        if (i === from) return
        const shift = i > from && at > mids[i] ? -1 : i < from && at < mids[i] ? 1 : 0
        if (shift) to = shift < 0 ? Math.max(to, i) : Math.min(to, i)
        r.style.transform = shift ? `translateY(${shift * (boxes[from].height + gap)}px)` : ''
      })
    }
    const end = (ev: globalThis.PointerEvent) => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', end)
      window.removeEventListener('pointercancel', end)
      ul.current?.classList.remove('is-dragging')
      rows.forEach((r) => {
        r.style.transform = ''
        r.classList.remove('is-lifted')
      })
      if (dragged.current && ev.type === 'pointerup') save(from, to)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', end)
    window.addEventListener('pointercancel', end)
  }

  const step = 'grid size-11 shrink-0 place-items-center rounded-[10px] text-ink-700 hover:bg-ink-100 disabled:opacity-30'
  return (
    <>
      <ul ref={ul} className={`reorder ${className}`}>
        {list.map((item, i) => (
          <li key={item.id} data-row className="flex items-center">
            <div className="min-w-0 flex-1">{children(item, i)}</div>
            {!fixed && list.length > 1 && (
              <>
                {arrows === item.id && (
                  <>
                    <button type="button" className={step} disabled={i === 0} aria-label={tr('Move {name} up', { name: nameOf(item) })} onClick={() => save(i, i - 1)}>
                      <ArrowUp size={18} aria-hidden />
                    </button>
                    <button type="button" className={step} disabled={i === list.length - 1} aria-label={tr('Move {name} down', { name: nameOf(item) })} onClick={() => save(i, i + 1)}>
                      <ArrowDown size={18} aria-hidden />
                    </button>
                  </>
                )}
                <button
                  type="button"
                  data-grip={item.id}
                  className="reorder-grip"
                  aria-label={tr('Move {name}', { name: nameOf(item) })}
                  aria-expanded={arrows === item.id}
                  onPointerDown={(e) => grab(e, i)}
                  onClick={() => !dragged.current && setArrows((a) => (a === item.id ? '' : item.id))}
                  onKeyDown={(e) => {
                    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
                    e.preventDefault()
                    save(i, e.key === 'ArrowUp' ? i - 1 : i + 1)
                  }}
                >
                  <GripVertical size={18} aria-hidden />
                </button>
              </>
            )}
          </li>
        ))}
      </ul>
      <p className="sr-only" aria-live="polite">{said}</p>
    </>
  )
}
