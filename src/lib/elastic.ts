// The page gives a little when it is pulled past its top or bottom, and springs back. The bars are outside the moving
// part, so they stand still. The browser's own bounce is off (index.css), because it takes the bars along.
// The transform is only there during the pull: an element with a transform carries every position: fixed child with it.
// While it moves, the page lies on a layer of its own (will-change) and the spring is a plain animation of the transform: then
// the browser moves the finished picture, and nothing is drawn again. Check with scripts/bounce-check.mjs.
import { useEffect, type RefObject } from 'react'
import { rubberBand } from './rubber.ts'

const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

const PULL_BACK = 0.012 // how strong the spring is (per ms): at rest again after about half a second
const FASTEST = 3 // px per ms: a very hard flick gives some 90 px, not half the screen

/** Where the page is, one step for each frame (60 a second), when it is let go `from` px away from its place at `speed` px per
 *  ms. A spring that never swings past its place. It starts at exactly that speed: no jerk when the finger lets go, and no
 *  stop when a fast scroll hits the end. */
export function settle(from: number, speed: number) {
  const v = Math.max(-FASTEST, Math.min(FASTEST, speed))
  const steps = [from]
  for (let ms = 1000 / 60; ms < 1200; ms += 1000 / 60) {
    const y = (from + (v + PULL_BACK * from) * ms) * Math.exp(-PULL_BACK * ms)
    steps.push(y)
    if (ms > 100 && Math.abs(y) < 0.3) break
  }
  steps.push(0)
  return steps
}

/** A touch that must not pull the page: maps, dialogs, fields, things that scroll or are held by themselves. */
export const pullBlocked = (e: TouchEvent) =>
  e.touches.length > 1 ||
  document.body.style.overflow === 'hidden' ||
  Boolean((e.target as Element).closest?.('[role="dialog"], [role="menu"], [role="slider"], input, textarea, video, canvas, .fixed, .leaflet-container, .maplibregl-map, .own-touch'))

export function useElastic(ref: RefObject<HTMLElement | null>, on: boolean) {
  useEffect(() => {
    if (!on) return
    let from: { x: number; y: number } | null = null // where the pull began; moves along while the page still scrolls
    let started = false // the finger's direction is known
    let offset = 0, drawn = 0, pace = 0 // where the pull is, when it was drawn, its px per ms
    let lastY = scrollY, lastT = 0, speed = 0, used = 0 // used: when a finger or wheel last moved the page
    let springing: Animation | null = null, path: number[] = [], caught = 0 // the spring that runs; caught: where a new pull met it
    const el = () => ref.current
    const atTop = () => scrollY <= 0
    const atEnd = () => scrollY + innerHeight >= document.documentElement.scrollHeight - 1

    const draw = (y: number) => {
      const now = performance.now()
      pace = (y - offset) / Math.max(8, now - drawn)
      drawn = now
      offset = y
      const x = el()
      if (!x) return
      if (y) x.style.willChange = 'transform'
      x.style.transform = y ? `translateY(${y}px)` : ''
    }
    /** stops the spring and tells where the page was */
    const stop = () => {
      const share = springing?.effect?.getComputedTiming().progress ?? null
      springing?.cancel()
      springing = null
      return share === null ? 0 : path[Math.round(share * (path.length - 1))]
    }
    const spring = (y: number, v: number) => {
      const x = el()
      if (!x) return
      stop()
      draw(0)
      x.style.willChange = 'transform'
      path = calm() ? [y, 0] : settle(y, v)
      const mine = (springing = x.animate(path.map((at) => ({ transform: `translateY(${at}px)` })), { duration: calm() ? 120 : ((path.length - 1) * 1000) / 60 }))
      mine.onfinish = () => {
        if (springing !== mine) return // a finger has the page again
        springing = null
        x.style.willChange = ''
      }
    }
    const letGo = () => {
      // the finger's own speed counts when it was still moving away from the place of the page
      if (offset) spring(offset, performance.now() - drawn < 50 && pace * offset > 0 ? pace : 0)
    }
    const start = (e: TouchEvent) => {
      letGo()
      from = pullBlocked(e) ? null : { x: e.touches[0].clientX, y: e.touches[0].clientY }
      started = false
    }
    const move = (e: TouchEvent) => {
      used = performance.now()
      if (!from || e.touches.length > 1) return
      const { clientX, clientY } = e.touches[0]
      const dy = clientY - from.y
      if (!started) {
        if (Math.abs(clientX - from.x) > Math.abs(dy)) return void (from = null) // a sideways row
        if (Math.abs(dy) < 6) return
        started = true
        // count from here: phones send the first move only after some 15 px, and the page would jump by them
        from = { x: clientX, y: clientY }
        if (e.cancelable && ((dy > 0 && atTop()) || (dy < 0 && atEnd()))) e.preventDefault()
        return
      }
      const pulls = offset ? Math.sign(offset) === Math.sign(dy) : (dy > 0 && atTop()) || (dy < 0 && atEnd())
      if (!pulls) {
        if (offset) draw(0)
        from = { x: clientX, y: clientY } // still scrolling: count from the place where the end is reached
        return
      }
      if (e.cancelable) e.preventDefault()
      if (!offset) caught = stop() // a finger that comes back during the spring takes over where the page is
      draw(rubberBand(dy, calm() ? 24 : innerHeight) + caught) // as far as an iPhone's own pages give
    }
    const end = () => {
      letGo()
      from = null
    }
    const wheel = () => void (used = performance.now())
    const scrolled = () => {
      const now = performance.now()
      // the last step is cut off by the end of the page, so the step before it counts too. A jump (a new page opened) has no
      // step before it and gives nothing.
      const step = (scrollY - lastY) / Math.max(8, now - lastT)
      const hit = now - lastT < 100 && step * speed > 0 ? Math.sign(step) * Math.max(Math.abs(speed), Math.abs(step)) : 0
      speed = step
      const reached = lastY !== scrollY && ((speed < 0 && atTop()) || (speed > 0 && atEnd()))
      lastY = scrollY
      lastT = now
      // only a scroll by hand: not a new page, not "go to top"
      if (reached && !offset && now - used < 3000 && !calm() && Math.abs(hit) > 0.15) spring(0, -hit)
    }
    window.addEventListener('touchstart', start, { passive: true })
    window.addEventListener('touchmove', move, { passive: false })
    window.addEventListener('touchend', end)
    window.addEventListener('touchcancel', end)
    window.addEventListener('wheel', wheel, { passive: true })
    window.addEventListener('scroll', scrolled, { passive: true })
    return () => {
      stop()
      draw(0)
      if (el()) el()!.style.willChange = ''
      window.removeEventListener('touchstart', start)
      window.removeEventListener('touchmove', move)
      window.removeEventListener('touchend', end)
      window.removeEventListener('touchcancel', end)
      window.removeEventListener('wheel', wheel)
      window.removeEventListener('scroll', scrolled)
    }
  }, [ref, on])
}
