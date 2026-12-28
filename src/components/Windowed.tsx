// One post of a long list. Far outside the screen its content is taken out and an empty space of the same height stays, so a
// long feed does not fill the phone's memory. What somebody is using stays: focus, an open writing box, a playing video.
import { useEffect, useRef, useState, type ReactNode } from 'react'

const tell = new WeakMap<Element, (e: IntersectionObserverEntry) => void>()
let watch: IntersectionObserver | undefined

export function Windowed({ children }: { children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  const [room, setRoom] = useState<number | null>(null) // null: the content is there
  useEffect(() => {
    const el = box.current!
    watch ??= new IntersectionObserver((all) => all.forEach((e) => tell.get(e.target)?.(e)), { rootMargin: '150% 0px' })
    tell.set(el, (e) => {
      if (e.isIntersecting) return setRoom(null)
      const used = el.contains(document.activeElement) || el.querySelector('textarea, input, [role=dialog]') || [...el.querySelectorAll('video, audio')].some((m) => !(m as HTMLMediaElement).paused)
      if (!used && e.boundingClientRect.height) setRoom(e.boundingClientRect.height)
    })
    watch.observe(el)
    return () => watch?.unobserve(el)
  }, [])
  return <div ref={box} style={room === null ? undefined : { height: room }}>{room === null && children}</div>
}
