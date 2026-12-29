// The glass on the phone's bottom bar follows a finger that slides along the bar, and settles on the nearest section.
// It is moved without React, once a frame: only the section under it is drawn again when that changes.
import { useCallback, useLayoutEffect, useRef, useState, type MouseEvent, type PointerEvent } from 'react'

const place = (pos: number) => `translate3d(${pos * 100}%, 0, 0)`

let rest = 0
/** The page behind rests while the glass moves (index.css). */
const quiet = (on: boolean) => {
  clearTimeout(rest)
  if (on) document.documentElement.dataset.sliding = ''
  else rest = window.setTimeout(() => delete document.documentElement.dataset.sliding, 500)
}

/** After the glass has set off: a page that is heavy to draw would hold its first step up. */
export const afterFrame = (fn: () => void) => requestAnimationFrame(() => setTimeout(fn, 0))

/** `at`: the section where the glass rests. Answers `over`, the section under a finger, or null. */
export function useGlassSwipe(count: number, at: number, onPick: (i: number) => void) {
  const glass = useRef<HTMLSpanElement>(null)
  const [over, setOver] = useState<number | null>(null)
  const from = useRef<{ id: number; x: number; box: DOMRect; to: number; pos: number; frame: number; moving: boolean } | null>(null)
  const swiped = useRef(false) // the click that ends a swipe opens nothing

  useLayoutEffect(() => {
    if (over === null && glass.current) glass.current.style.transform = place(Math.max(0, at))
  }, [at, over])

  const follow = useCallback(function step() {
    const f = from.current, el = glass.current
    if (!f || !el) return
    const by = (f.to - f.pos) * 0.55 // more than half of the way each frame: close to the finger, and never a jump
    f.pos += by
    el.style.transform = place(f.pos)
    const pull = Math.min(0.28, Math.abs(by) * 1.2)
    ;(el.firstElementChild as HTMLElement).style.transform = `scale(${1.06 + pull}, ${1.03 - pull * 0.5})`
    f.frame = requestAnimationFrame(step)
  }, [])

  function move(e: PointerEvent<HTMLElement>) {
    const f = from.current
    if (f?.id !== e.pointerId) return
    if (!f.moving && Math.abs(e.clientX - f.x) < 8) return // still a tap
    f.to = Math.min(count - 1, Math.max(0, ((e.clientX - f.box.left) / f.box.width) * count - 0.5))
    if (!f.moving) {
      f.moving = swiped.current = true
      e.currentTarget.setPointerCapture(e.pointerId)
      f.frame = requestAnimationFrame(follow)
    }
    setOver(Math.round(f.to)) // the same number draws nothing
  }
  function end(e: PointerEvent<HTMLElement>) {
    const f = from.current
    if (f?.id !== e.pointerId) return
    from.current = null
    quiet(false)
    cancelAnimationFrame(f.frame)
    setOver(null)
    if (f.moving && e.type === 'pointerup') onPick(Math.round(f.to))
  }
  return {
    glass,
    over,
    bar: {
      onPointerDown: (e: PointerEvent<HTMLElement>) => {
        if (!e.isPrimary || e.button) return
        swiped.current = false
        quiet(true)
        from.current = { id: e.pointerId, x: e.clientX, box: e.currentTarget.getBoundingClientRect(), to: 0, pos: Math.max(0, at), frame: 0, moving: false }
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
