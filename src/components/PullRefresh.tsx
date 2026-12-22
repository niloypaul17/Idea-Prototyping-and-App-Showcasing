// Pull the page down to load it again (Home's feed). Two hands come from the sides and meet as you pull: that far is
// enough, let go. Works the same in every phone browser and in the installed app: the browser's own pull-to-reload is
// switched off while this is on screen (index.css .own-pull). Computers have a Refresh button instead (Feed.tsx).
import { useEffect, useRef, useState } from 'react'
import { HAND_DARK, HAND_GREEN } from './Logo'
import { t } from '../lib/i18n'

const ENOUGH = 70 // px on screen
const EVENT = 'hm-refresh-home'
/** Home pressed while on Home: go up and load again. */
export const refreshHome = () => window.dispatchEvent(new Event(EVENT))

export function PullRefresh({ onRefresh }: { onRefresh: () => Promise<unknown> }) {
  const [pull, setPull] = useState(0)
  const [busy, setBusy] = useState(false)
  const run = useRef(onRefresh)
  useEffect(() => {
    run.current = onRefresh
  }, [onRefresh])

  useEffect(() => {
    let from: { x: number; y: number } | null = null
    let far = 0
    let working = false
    const go = async () => {
      if (working) return
      working = true
      setBusy(true)
      // at least a moment, so a fast answer does not look like nothing happened
      await Promise.all([run.current().catch(() => {}), new Promise((r) => setTimeout(r, 600))])
      working = false
      setBusy(false)
      setPull(0)
    }
    const start = (e: TouchEvent) => {
      const el = e.target as Element
      const blocked = working || scrollY > 0 || e.touches.length > 1 || document.body.style.overflow === 'hidden' || el.closest('[role="dialog"], [role="menu"], input, textarea, video, .leaflet-container')
      from = blocked ? null : { x: e.touches[0].clientX, y: e.touches[0].clientY }
      far = 0
    }
    const move = (e: TouchEvent) => {
      if (!from) return
      const dx = e.touches[0].clientX - from.x
      const dy = e.touches[0].clientY - from.y
      if (!far && (dy < 0 || Math.abs(dx) > Math.abs(dy))) return void (from = null) // scrolling down, or swiping stories
      if (dy < 8) return
      if (e.cancelable) e.preventDefault()
      far = Math.min(110, dy * 0.5) // heavier the further you pull
      setPull(far)
    }
    const end = () => {
      if (!from) return
      from = null
      if (far >= ENOUGH) void go()
      else setPull(0)
      far = 0
    }
    const home = () => {
      window.scrollTo({ top: 0, behavior: 'smooth' })
      void go()
    }
    document.documentElement.classList.add('own-pull')
    window.addEventListener('touchstart', start, { passive: true })
    window.addEventListener('touchmove', move, { passive: false })
    window.addEventListener('touchend', end)
    window.addEventListener('touchcancel', end)
    window.addEventListener(EVENT, home)
    return () => {
      document.documentElement.classList.remove('own-pull')
      window.removeEventListener('touchstart', start)
      window.removeEventListener('touchmove', move)
      window.removeEventListener('touchend', end)
      window.removeEventListener('touchcancel', end)
      window.removeEventListener(EVENT, home)
    }
  }, [])

  const shown = busy ? ENOUGH : pull
  const apart = (1 - Math.min(1, shown / ENOUGH)) * 14
  return (
    <div className="pull" role="status" data-busy={busy} data-held={pull > 0 && !busy} style={{ transform: `translate(-50%, ${shown - 64}px)`, opacity: shown ? 1 : 0 }}>
      <svg width="34" height="34" viewBox="0 0 24 24" fill="none" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <g className="pull-hands">
          <g transform={`translate(${apart} 0)`} stroke="var(--hand-dark)">{HAND_DARK.map((d) => <path key={d} d={d} />)}</g>
          <g transform={`translate(${-apart} 0)`} stroke="var(--color-accent-strong)">{HAND_GREEN.map((d) => <path key={d} d={d} />)}</g>
        </g>
      </svg>
      <span className="sr-only">{busy ? t('Loading the newest posts') : ''}</span>
    </div>
  )
}
