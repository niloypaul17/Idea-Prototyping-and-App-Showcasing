// The normal post box, opened with something the person just changed (a new photo, a new cover, new words). They can
// change it and choose who sees it; nothing is posted until they press Post.
import { useSession } from '../../hooks/useSession'
import { Composer } from './Composer'

export type Share = { text: string; files: File[] }

export function SharePost({ share, onClose, onPosted }: { share: Share; onClose: () => void; onPosted?: () => void }) {
  const { session, circle } = useSession()
  if (!circle || !session) return null
  return <Composer circle={circle.id} circleName={circle.name} me={session.user.id} start={share.text} photos={share.files} onClose={onClose} onPosted={onPosted} />
}
