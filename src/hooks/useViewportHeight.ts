// The visible part of the screen, for full-screen views like the tour chat.
// When the phone keyboard opens, the visible area shrinks (window.visualViewport). We write its height
// and top to CSS variables (--vvh, --vvt) so the chat fits above the keyboard instead of being cut
// off, and put `kb-open` on <html> so the bottom bar and footer step aside while typing.
import { useEffect } from 'react'

export function useViewportHeight() {
  useEffect(() => {
    const vv = window.visualViewport
    const root = document.documentElement
    if (!vv) return
    let frame = 0
    const update = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        root.style.setProperty('--vvh', `${Math.round(vv.height)}px`)
        root.style.setProperty('--vvt', `${Math.round(vv.offsetTop)}px`)
        // more than 150 px hidden at the bottom: a keyboard is open
        root.classList.toggle('kb-open', window.innerHeight - vv.height > 150)
      })
    }
    update()
    vv.addEventListener('resize', update)
    vv.addEventListener('scroll', update)
    return () => {
      cancelAnimationFrame(frame)
      vv.removeEventListener('resize', update)
      vv.removeEventListener('scroll', update)
      root.classList.remove('kb-open')
    }
  }, [])
}
