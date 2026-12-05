// Phone bottom bar size (owner, 6 Dec): it gets smaller while you scroll down to read, and goes back to
// full size as soon as you scroll up or stop scrolling. Near the top of the page it is always full size.
import { useEffect, useState } from 'react'

export function useCompactOnScroll(threshold = 8, settleMs = 250) {
  const [compact, setCompact] = useState(false)
  useEffect(() => {
    let last = window.scrollY
    let ticking = false
    let settle: ReturnType<typeof setTimeout> | undefined
    const onScroll = () => {
      // stopped scrolling for a moment: full size again
      clearTimeout(settle)
      settle = setTimeout(() => setCompact(false), settleMs)
      if (ticking) return
      ticking = true
      requestAnimationFrame(() => {
        const y = window.scrollY
        if (y < 64) setCompact(false)
        else if (y - last > threshold) setCompact(true)
        else if (last - y > threshold) setCompact(false)
        last = y
        ticking = false
      })
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      clearTimeout(settle)
      window.removeEventListener('scroll', onScroll)
    }
  }, [threshold, settleMs])
  return compact
}
