// The glass on the phone's bottom bar follows a finger that slides along the bar, and settles on the nearest section.
import { useRef, useState, type MouseEvent, type PointerEvent } from 'react'

/** `pos`: where the glass is, counted in sections (1.5: between the second and the third); `pull`: how far its speed stretches it */
export function useGlassSwipe(count: number, onPick: (i: number) => void) {
  const [held, setHeld] = useState<{ pos: number; pull: number } | null>(null)
  const from = useRef<{ id: number; x: number; lastX: number; lastT: number; moving: boolean } | null>(null)
  const swiped = useRef(false) // the click that ends a swipe opens nothing

  function move(e: PointerEvent<HTMLElement>) {
    const f = from.current
    if (f?.id !== e.pointerId) return
    if (!f.moving) {
      if (Math.abs(e.clientX - f.x) < 8) return // still a tap
      f.moving = swiped.current = true
      e.currentTarget.setPointerCapture(e.pointerId)
    }
    const box = e.currentTarget.getBoundingClientRect()
    const speed = Math.abs(e.clientX - f.lastX) / Math.max(8, e.timeStamp - f.lastT) // px per ms
    Object.assign(f, { lastX: e.clientX, lastT: e.timeStamp })
    setHeld({ pos: Math.min(count - 1, Math.max(0, ((e.clientX - box.left) / box.width) * count - 0.5)), pull: Math.min(0.3, speed * 0.25) })
  }
  function end(e: PointerEvent<HTMLElement>) {
    const f = from.current
    if (f?.id !== e.pointerId) return
    from.current = null
    setHeld(null)
    if (f.moving && held && e.type === 'pointerup') onPick(Math.round(held.pos))
  }
  return {
    held,
    bar: {
      onPointerDown: (e: PointerEvent<HTMLElement>) => {
        if (!e.isPrimary || e.button) return
        swiped.current = false
        from.current = { id: e.pointerId, x: e.clientX, lastX: e.clientX, lastT: e.timeStamp, moving: false }
      },
      onPointerMove: move,
      onPointerUp: end,
      onPointerCancel: end,
      onClickCapture: (e: MouseEvent) => {
        if (!swiped.current || !e.detail) return // detail 0: the keyboard
        swiped.current = false
        e.preventDefault()
        e.stopPropagation()
      },
    },
  }
}
