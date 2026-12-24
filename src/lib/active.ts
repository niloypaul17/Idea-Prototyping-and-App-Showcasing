// "Active now": everything I'm part of that is still going on, in one list (owner, 3 Dec).
//   - requests and offers in progress (open and waiting, or matched: helping / getting help)
//   - relay legs I carry (asked, accepted or carrying)
// Events are not here (owner, 24 Dec): they have their own page.
// Things that need me now come first; waiting last. Pure: the hook useActive loads the
// rows, this file only decides what to show. Tested in tests/active.test.ts.

export type ActivePost = {
  id: string
  title: string
  type: string
  status: string
  author_id: string
  requester_id: string | null
  helper_id: string | null
  expires_at: string
}
export type ActiveHop = { id: string; post_id: string; status: string; drop_label: string }

export type ActiveKind = 'help' | 'relay'
export type ActiveItem = {
  id: string // 'post:…' or 'hop:…'
  kind: ActiveKind
  title: string
  label: string // what is happening, e.g. "You are helping"
  to: string // where tapping it goes
  rank: number // 0 = needs you now … 3 = waiting
}

const HOP_LABEL: Record<string, [string, number]> = {
  asked: ['Asked to carry a relay leg', 1],
  accepted: ['Relay leg to carry', 1],
  carrying: ['Carrying a relay leg', 0],
}

export function buildActive({
  me,
  now,
  posts,
  hops,
}: {
  me: string
  now: Date
  posts: ActivePost[]
  hops: ActiveHop[]
}): ActiveItem[] {
  const items: ActiveItem[] = []

  for (const p of posts) {
    if (p.status === 'matched') {
      const helping = p.helper_id === me
      items.push({
        id: `post:${p.id}`,
        kind: 'help',
        title: p.title,
        label: helping ? 'You are helping' : 'Getting help',
        to: `/post/${p.id}`,
        rank: 0,
      })
    } else if (p.status === 'open' && p.author_id === me && new Date(p.expires_at) > now) {
      items.push({
        id: `post:${p.id}`,
        kind: 'help',
        title: p.title,
        label: p.type === 'offer' ? 'Your offer is open' : 'Waiting for a helper',
        to: `/post/${p.id}`,
        rank: 3,
      })
    }
  }

  for (const h of hops) {
    const look = HOP_LABEL[h.status]
    if (!look) continue // delivered: finished
    items.push({
      id: `hop:${h.id}`,
      kind: 'relay',
      title: h.drop_label ? `Hand over at ${h.drop_label}` : 'Relay leg',
      label: look[0],
      to: `/post/${h.post_id}`,
      rank: look[1],
    })
  }

  // stable sort by rank: within a rank, the order above (helps, relays) stays
  return items.sort((a, b) => a.rank - b.rank)
}

/** True when something in Active now was not there the last time you opened the Active now screen
 *  (the phone top bar dot flashes only then). `seen` = ids saved when you last opened it. */
export function hasUnseen(items: ActiveItem[] | null, seen: string[]): boolean {
  return (items ?? []).some((i) => !seen.includes(i.id))
}

/** The ids to save as seen when you open the Active now screen (only what is still going on). */
export function markSeen(items: ActiveItem[] | null): string[] {
  return (items ?? []).map((i) => i.id)
}
