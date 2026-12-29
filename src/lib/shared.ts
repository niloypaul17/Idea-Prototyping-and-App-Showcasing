// The links people send each other. Without an account they open as pages/Shared.tsx: one item, only to look at.
const ID = '([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})'
const LINKS = [
  ['feed', new RegExp(`^/feed/${ID}$`)],
  ['help', new RegExp(`^/post/${ID}$`)],
  ['listing', new RegExp(`^/(?:opportunities|to-let)/${ID}$`)],
  ['game', new RegExp(`^/games/g/${ID}$`)],
  ['event', /^\/(?:events|tours)\/join\/([A-Za-z0-9]{8})$/],
] as const
export type SharedLink = { kind: (typeof LINKS)[number][0]; id: string }

export function sharedLink(path: string): SharedLink | null {
  for (const [kind, form] of LINKS) {
    const id = form.exec(path)?.[1]
    if (id) return { kind, id }
  }
  return null
}
