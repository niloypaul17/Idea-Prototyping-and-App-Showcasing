// Phone bars that slide away while you scroll down to read, and come back as soon as you scroll up
// (like Instagram and Facebook). Near the top of the page they always show.
import { useEffect, useState } from 'react'

export function useHideOnScroll(threshold = 8) {
  const [hidden, setHidden] = useState(false)
  useEffect(() => {
    let last = window.scrollY
    let ticking = false
    const onScroll = () => {
      if (ticking) return
      ticking = true
      requestAnimationFrame(() => {
        const y = window.scrollY
        if (y < 64) setHidden(false)
        else if (y - last > threshold) setHidden(true)
        else if (last - y > threshold) setHidden(false)
        last = y
        ticking = false
      })
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [threshold])
  return hidden
}
