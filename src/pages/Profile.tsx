// Someone else's profile (/u/:id). Your own is /me.
import { Navigate, useParams } from 'react-router'
import { useSession } from '../hooks/useSession'
import { ProfileBody } from '../components/ProfileBody'

export default function Profile() {
  const { id = '' } = useParams()
  const me = useSession().session?.user.id ?? ''
  if (id === me) return <Navigate to="/me" replace />
  return (
    <div className="mx-auto max-w-[640px] px-4 pb-10 pt-4 md:pt-6">
      <ProfileBody id={id} me={me} />
    </div>
  )
}
