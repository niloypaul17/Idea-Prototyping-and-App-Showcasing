// True on a phone-width screen (the same 768 px line as Tailwind's md:), and follows turning or resizing.
import { useSyncExternalStore } from 'react'

const query = matchMedia('(max-width: 767px)')
const watch = (changed: () => void) => {
  query.addEventListener('change', changed)
  return () => query.removeEventListener('change', changed)
}
export const usePhone = () => useSyncExternalStore(watch, () => query.matches)
