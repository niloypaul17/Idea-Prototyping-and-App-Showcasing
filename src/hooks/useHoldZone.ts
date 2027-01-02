// Hold a finger or the mouse on a video or story: `start` is told if it is the left or right third, and gives back what ends
// it again. A swipe is not a hold, the tap that lets go does nothing, and the phone's own long-press menu stays away.
import { useEffect, useEffectEvent, type RefObject } from 'react'
import { swallowNextTap } from './useHold'

/** `off`: what lies on top and keeps its own touch. */
export function useHoldZone(ref: RefObject<HTMLElement | null>, off: string, start: (side: boolean) => (() => void) | undefined) {
  const begin = useEffectEvent(start)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    let timer = 0
    let from: { x: number; y: number } | null = null
    let stop: (() => void) | undefined
    let touch = false
    const end = () => {
      window.clearTimeout(timer)
      from = null
      stop?.()
      stop = undefined
    }
    const down = (e: PointerEvent) => {
      if (from) return end() // a second finger
      if (e.button || (e.target as Element).closest(off)) return
      const box = el.getBoundingClientRect(), x = (e.clientX - box.left) / box.width
      touch = e.pointerType !== 'mouse'
      from = { x: e.clientX, y: e.clientY }
      timer = window.setTimeout(() => {
        stop = begin(x < 1 / 3 || x > 2 / 3)
        if (!stop) return
        navigator.vibrate?.(12)
        swallowNextTap()
      }, 350)
    }
    const move = (e: PointerEvent) => void (from && !stop && Math.hypot(e.clientX - from.x, e.clientY - from.y) > 10 && end())
    const still = (e: TouchEvent) => void (stop && (e.preventDefault(), e.stopPropagation())) // no scrolling, no swipe down
    const menu = (e: Event) => void (from && touch && e.preventDefault())
    el.addEventListener('pointerdown', down)
    el.addEventListener('touchmove', still, { passive: false })
    el.addEventListener('contextmenu', menu)
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', end)
    window.addEventListener('pointercancel', end)
    window.addEventListener('blur', end)
    return () => {
      end()
      el.removeEventListener('pointerdown', down)
      el.removeEventListener('touchmove', still)
      el.removeEventListener('contextmenu', menu)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', end)
      window.removeEventListener('pointercancel', end)
      window.removeEventListener('blur', end)
    }
  }, [ref, off])
}
