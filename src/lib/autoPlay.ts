// Videos in the feed start by themselves when they are scrolled to the middle of the screen (owner, 2 Jan 2027). One at a
// time; it rests when it leaves the screen. Browsers allow this only without sound: after one tap on the speaker the next
// ones play with it. Never with data saver or reduced motion, under a blur, or behind an open window.
type Player = { play: () => void; pause: () => void }
const players = new Map<Element, Player>()
const seen = new Map<Element, number>() // how much of it is on the screen, 0 to 1
const rests = new Set<Element>() // stopped by the person, or at its end: not again until it has left the screen
let current: Element | null = null
let timer = 0
export const sound = { on: false }

export const mayAutoPlay = () =>
  !matchMedia('(prefers-reduced-motion: reduce)').matches && !(navigator as { connection?: { saveData?: boolean } }).connection?.saveData

/** The one to play: most of it can be seen, and it is the nearest to the middle. */
export function pickOne<T>(list: { id: T; share: number; middle: number }[], height: number): T | null {
  return list.filter((x) => x.share >= 0.6).sort((a, b) => Math.abs(a.middle - height / 2) - Math.abs(b.middle - height / 2))[0]?.id ?? null
}

function choose() {
  if (document.hidden || document.querySelector('dialog[open], [role="dialog"]')) return
  const list = [...seen].filter(([el]) => !rests.has(el) && !el.closest('[inert]')).map(([id, share]) => {
    const r = id.getBoundingClientRect()
    return { id, share, middle: (r.top + r.bottom) / 2 }
  })
  const next = pickOne(list, innerHeight)
  if (next === current) return
  if (current) players.get(current)?.pause()
  current = next
  if (next) players.get(next)?.play()
}
const soon = () => {
  clearTimeout(timer)
  timer = window.setTimeout(choose, 250) // what only flies past is not loaded
}

let watch: IntersectionObserver | null = null
export function joinAutoPlay(el: Element, player: Player) {
  watch ??= new IntersectionObserver((list) => {
    for (const e of list) {
      // of a video taller than the screen: how much of the screen it fills
      const share = Math.max(e.intersectionRatio, e.intersectionRect.height / innerHeight)
      seen.set(e.target, share)
      if (share < 0.3) {
        rests.delete(e.target)
        if (e.target === current) {
          players.get(current)?.pause()
          current = null
        }
      }
    }
    soon()
  }, { threshold: [0, 0.3, 0.6, 0.9] })
  players.set(el, player)
  watch.observe(el)
  return () => {
    watch?.unobserve(el)
    players.delete(el)
    seen.delete(el)
    rests.delete(el)
    if (current === el) current = null
  }
}
/** The person stopped it (or it ended), or started it by hand: then any other one stops. */
export function byHand(el: Element, plays: boolean) {
  if (!players.has(el)) return
  if (!plays) return void rests.add(el)
  rests.delete(el)
  if (current && current !== el) players.get(current)?.pause()
  current = el
}
