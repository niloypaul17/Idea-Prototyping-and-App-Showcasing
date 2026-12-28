// Where this visit has been, so the back button can go one level UP (a topic to Settings, a game to Games) without
// adding pages to the phone's own history. trail[n] is the page at place n of the browser's history (history.state.idx).
import { useEffect } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { parentOf } from '../components/navItems.ts'

export type Step = { back: number } | { to: string } // so many steps back, or put this page in the place of the open one

/** The trail after page `path` was shown at place `idx`. A new page there means the browser forgot what came after it. */
export const noted = (trail: string[], idx: number, path: string) =>
  trail[idx] === path ? trail : [...trail.slice(0, idx), path]

/** From `path` at place `idx`: back to its parent when this visit has been there, otherwise the parent takes its place. */
export function stepUp(trail: string[], idx: number, path: string, parent: string): Step {
  // people, posts and hashtags belong to no section: they go back to the page they were opened from
  const loose = /^\/(u|feed|tag)\//.test(path)
  for (let i = idx - 1; i >= 0; i--) if (trail[i] && (loose ? trail[i] !== path : trail[i] === parent)) return { back: idx - i }
  return { to: parent }
}

const KEY = 'hm-trail'
const read = (): string[] => {
  try {
    return JSON.parse(sessionStorage.getItem(KEY) ?? '[]') as string[]
  } catch {
    return []
  }
}
const place = () => Number(window.history.state?.idx ?? 0)

/** Notes every page of this visit; used once, in App. */
export function useTrail() {
  const path = useLocation().pathname
  useEffect(() => {
    try {
      sessionStorage.setItem(KEY, JSON.stringify(noted(read(), place(), path)))
    } catch {
      /* no storage: back opens the parent */
    }
  }, [path])
}

/** One level up from the open page. */
export function useGoUp() {
  const navigate = useNavigate()
  const { pathname: path, search } = useLocation()
  return () => {
    // tickets and hotels opened from an event belong to that event
    const event = /^\/(stay|tickets)$/.test(path) && /[?&]tour=([0-9a-f-]{36})/.exec(search)?.[1]
    const step = stepUp(read(), place(), path, event ? `/events/${event}` : parentOf(path))
    if ('back' in step) void navigate(-step.back)
    else void navigate(step.to, { replace: true })
  }
}
