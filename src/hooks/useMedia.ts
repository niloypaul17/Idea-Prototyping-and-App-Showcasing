// true while the window fits a CSS media query, e.g. useMedia('(min-width: 768px)'). For parts that must not even be
// loaded on the other size: glass controls that are only hidden still work, and freeze a phone (they have no width there).
import { useSyncExternalStore } from 'react'

export const useMedia = (query: string) =>
  useSyncExternalStore(
    (change) => {
      const m = window.matchMedia(query)
      m.addEventListener('change', change)
      return () => m.removeEventListener('change', change)
    },
    () => window.matchMedia(query).matches,
  )
