// Hold a finger on something (or right-click it on a computer) to open its menu.
// Used for messages in a chat and for the cards on the Events page.
import { useRef, type MouseEvent, type PointerEvent } from 'react'

/** Lifting the finger can count as a tap on the menu that just opened under it: swallow that one tap. */
export function swallowNextTap() {
  const eat = (e: Event) => (e.preventDefault(), e.stopPropagation())
  window.addEventListener('click', eat, { capture: true, once: true })
  const lifted = () => window.setTimeout(() => window.removeEventListener('click', eat, true), 350)
  window.addEventListener('pointerup', lifted, { once: true })
  window.addEventListener('pointercancel', lifted, { once: true })
}

export function useHold(open: (id: string) => void) {
  const t = useRef<{ timer: number; x: number; y: number } | null>(null)
  const fired = useRef(0) // when the menu last opened, so the tap that ends the hold does not also open the photo or file
  const cancel = () => {
    if (t.current) window.clearTimeout(t.current.timer)
    t.current = null
  }
  return (id: string) => ({
    // photos, files and links are buttons too: holding them must open the menu (only the audio player keeps its own touch)
    onClickCapture: (e: MouseEvent) => {
      if (Date.now() - fired.current < 700) (e.preventDefault(), e.stopPropagation())
    },
    onPointerDown: (e: PointerEvent) => {
      if (e.pointerType === 'mouse' || (e.target as Element).closest('audio')) return
      cancel()
      t.current = {
        x: e.clientX,
        y: e.clientY,
        timer: window.setTimeout(() => {
          navigator.vibrate?.(12)
          fired.current = Date.now()
          swallowNextTap()
          open(id)
          t.current = null
        }, 450),
      }
    },
    onPointerMove: (e: PointerEvent) => {
      if (t.current && Math.hypot(e.clientX - t.current.x, e.clientY - t.current.y) > 10) cancel()
    },
    onPointerUp: cancel,
    onPointerCancel: cancel,
    onContextMenu: (e: MouseEvent) => {
      e.preventDefault()
      if (Date.now() - fired.current < 700) return // the phone's own long press, just after ours
      if (t.current) swallowNextTap() // a finger, not the mouse
      cancel()
      fired.current = Date.now()
      open(id)
    },
  })
}
