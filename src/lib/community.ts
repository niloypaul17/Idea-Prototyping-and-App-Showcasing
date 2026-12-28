// Which community counts right now. The chooser at the top stands on one community or on "All". Some screens (Help, a
// leaderboard) need one even then: the one picked there, else the one I use most, else the AI's idea, else the biggest.
export type Need = { id: string; by: 'me' | 'ai'; at: number }
export type Rank = { circle_id: string; activity: number; members: number }

export const VIEW_KEY = 'haatmilao.circle'
export const NEED_KEY = 'haatmilao.circle.need'
const AI_DAYS = 7 * 86_400_000

/** the community that is chosen at the top, or null for all */
export const chosenOf = <T extends { id: string }>(circles: T[], view: string | null) => circles.find((c) => c.id === view) ?? null

export function neededOf<T extends { id: string }>(circles: T[], view: string | null, need: Need | null, ranks: Rank[], now = Date.now()): { circle: T | null; byAi: boolean; unsure: boolean } {
  const find = (id?: string) => circles.find((c) => c.id === id)
  const chosen = chosenOf(circles, view)
  if (chosen) return { circle: chosen, byAi: false, unsure: false }
  const picked = need?.by === 'me' ? find(need.id) : undefined
  if (picked) return { circle: picked, byAi: false, unsure: false }
  const most = [...ranks].sort((a, b) => b.activity - a.activity)[0]
  const used = most?.activity > 0 ? find(most.circle_id) : undefined
  if (used) return { circle: used, byAi: false, unsure: false }
  const idea = need?.by === 'ai' && now - need.at < AI_DAYS ? find(need.id) : undefined
  if (idea) return { circle: idea, byAi: true, unsure: false }
  const biggest = [...ranks].sort((a, b) => b.members - a.members)[0]
  return { circle: find(biggest?.circle_id) ?? circles[0] ?? null, byAi: false, unsure: circles.length > 1 }
}

export function readNeed(): Need | null {
  try {
    const n = JSON.parse(localStorage.getItem(NEED_KEY) ?? 'null') as Need | null
    return typeof n?.id === 'string' ? n : null
  } catch {
    return null
  }
}
