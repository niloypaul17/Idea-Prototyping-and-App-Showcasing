// Swipe down to go back, for a photo, video or story over the whole screen: it follows the finger, closes after a long or
// quick swipe, and springs back after a short one. Sideways swipes and two fingers are left alone.
import { useEffect, useEffectEvent, type RefObject } from 'react'

const FAR = 110 // px that close it
const QUICK = 0.5 // px per ms that close it earlier

export function useSwipeDown(ref: RefObject<HTMLElement | null>, onClose: () => void) {
  const close = useEffectEvent(onClose)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    let from: { x: number; y: number } | null = null
    let on = false // it is a swipe down
    let y = 0, speed = 0, last = { y: 0, t: 0 }
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
    const back = () => {
      from = null
      if (!on) return
      on = false
      el.style.transition = calm ? '' : 'transform 0.3s cubic-bezier(0.22, 1, 0.36, 1)'
      el.style.transform = ''
    }
    const start = (e: TouchEvent) => {
      if (e.touches.length > 1 || (visualViewport?.scale ?? 1) > 1.01 || (e.target as Element).closest('input, .st-people, .st-react, .app-sheet, .full-choices')) return back()
      from = { x: e.touches[0].clientX, y: e.touches[0].clientY }
    }
    const move = (e: TouchEvent) => {
      if (!from) return
      const { clientX, clientY } = e.touches[0]
      if (!on) {
        const dx = clientX - from.x, dy = clientY - from.y
        if (Math.hypot(dx, dy) < 8) return
        if (dy <= Math.abs(dx)) return void (from = null)
        on = true
        from.y = clientY
        speed = 0
        last = { y: clientY, t: e.timeStamp }
        el.style.transition = 'none'
      }
      if (e.cancelable) e.preventDefault() // also keeps the tap for "next story" away
      y = Math.max(0, clientY - from.y)
      if (e.timeStamp > last.t) speed = (clientY - last.y) / (e.timeStamp - last.t)
      last = { y: clientY, t: e.timeStamp }
      el.style.transform = `translateY(${y}px) scale(${1 - Math.min(0.1, y / 3000)})`
    }
    const end = (e: TouchEvent) => {
      if (!on || !(y > FAR || (y > 30 && speed > QUICK && e.timeStamp - last.t < 100))) return back()
      from = null
      on = false
      if (calm) return close()
      el.style.transition = 'transform 0.18s ease-in'
      el.style.transform = 'translateY(100%)'
      setTimeout(() => close(), 180)
    }
    el.addEventListener('touchstart', start, { passive: true })
    el.addEventListener('touchmove', move, { passive: false })
    el.addEventListener('touchend', end)
    el.addEventListener('touchcancel', back)
    return () => {
      el.removeEventListener('touchstart', start)
      el.removeEventListener('touchmove', move)
      el.removeEventListener('touchend', end)
      el.removeEventListener('touchcancel', back)
    }
  }, [ref])
}
