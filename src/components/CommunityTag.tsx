import { useSession } from '../hooks/useSession'

// A small "from <community>" note on a game or listing, shown when it is posted under one of my communities.
export function CommunityTag({ id }: { id: string | null | undefined }) {
  const { circles } = useSession()
  const name = id ? circles.find((c) => c.id === id)?.name : undefined
  if (!name) return null
  return <span className="truncate rounded-md bg-accent-tint px-1.5 py-0.5 text-[12px] font-medium text-accent-strong">{name}</span>
}
