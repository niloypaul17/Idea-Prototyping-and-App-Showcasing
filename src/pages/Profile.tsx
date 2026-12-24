// Someone else's profile (/u/:id). Your own is /me.
import { Navigate, useParams } from 'react-router'
import { useSession } from '../hooks/useSession'
import { BackButton } from '../components/ui'
import { ProfileBody } from '../components/ProfileBody'

export default function Profile() {
  const { id = '' } = useParams()
  const me = useSession().session?.user.id ?? ''
  if (id === me) return <Navigate to="/me" replace />
  return (
    <div className="page-wide px-4 pb-10 pt-3 md:px-6">
      <BackButton className="-ml-2 text-ink-700 hover:bg-ink-100" />
      <ProfileBody id={id} me={me} />
    </div>
  )
}
