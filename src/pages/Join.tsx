import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { ArrowLeft } from 'lucide-react'
import { supabase, errorText } from '../lib/supabase'
import { afterLoginPath } from '../lib/afterLogin'
import { currentPosition } from '../lib/geo'
import { checkOptional } from '../lib/feed'
import { useSession } from '../hooks/useSession'
import { Button, Card, Field, Notice, PageHeader, inputClass } from '../components/ui'
import { Backdrop } from '../components/Backdrop'

// Circles are the groups help happens in: a campus, office, neighbourhood or trip.
// Join one with its code, or start a new one and share the code.
export default function Join() {
  const { circles, refresh, setCircleId } = useSession()
  const navigate = useNavigate()
  const [code, setCode] = useState('')
  const [name, setName] = useState('')
  const [kind, setKind] = useState('campus')
  const [busy, setBusy] = useState<'join' | 'create' | null>(null)
  const [error, setError] = useState('')
  const [games, setGames] = useState(false) // true once the database knows game communities (same migration)
  useEffect(() => void checkOptional().then(setGames), [])

  async function join(e: FormEvent) {
    e.preventDefault()
    setBusy('join')
    setError('')
    const { data, error } = await supabase.rpc('join_circle', { p_code: code })
    setBusy(null)
    if (error) return setError(errorText(error))
    await refresh()
    setCircleId(data)
    navigate(afterLoginPath(), { replace: true })
  }

  async function create(e: FormEvent) {
    e.preventDefault()
    setBusy('create')
    setError('')
    const here = await currentPosition().catch(() => null)
    const { data, error } = await supabase.rpc('create_circle', {
      p_name: name,
      p_kind: kind,
      p_lat: here?.lat ?? null,
      p_lng: here?.lng ?? null,
    })
    setBusy(null)
    if (error) return setError(errorText(error))
    await refresh()
    setCircleId(data)
    navigate('/me', { replace: true })
  }

  return (
    <div className="mx-auto min-h-dvh w-full max-w-[480px] pb-10 md:pt-12">
      <Backdrop live={false} />
      <PageHeader
        title={circles.length ? 'Communities' : 'Join a community'}
        subtitle="Your campus, area or group"
        action={
          // a first-time member has nowhere to go back to: they need a community first
          circles.length > 0 && (
            <Button kind="secondary" className="h-11! shrink-0 px-3! text-sm!" onClick={() => (window.history.state?.idx > 0 ? navigate(-1) : navigate('/'))}>
              <ArrowLeft size={16} aria-hidden /> Back
            </Button>
          )
        }
      />
      <div className="rise-in space-y-4 px-4">
        {error && <Notice>{error}</Notice>}
        <Card className="p-4">
          <form onSubmit={join} className="space-y-3">
            <Field label="Community code" hint="AIUB students: use AIUB26">
              <input
                className={`${inputClass} font-mono uppercase tracking-widest`}
                required
                maxLength={12}
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder="AIUB26"
              />
            </Field>
            <Button type="submit" className="w-full" busy={busy === 'join'}>
              Join community
            </Button>
          </form>
        </Card>

        <Card className="p-4">
          <form onSubmit={create} className="space-y-3">
            <p className="text-[15px] font-medium text-ink-950">Start a new community</p>
            <Field label="Name">
              <input
                className={inputClass}
                required
                minLength={2}
                maxLength={60}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Hall 2 residents"
              />
            </Field>
            <Field label="Type">
              <select className={inputClass} value={kind} onChange={(e) => setKind(e.target.value)}>
                <option value="campus">Campus</option>
                <option value="office">Office</option>
                <option value="neighbourhood">Neighbourhood</option>
                <option value="club">Club</option>
                {games && <option value="game">Game community</option>}
                <option value="trip">Trip group</option>
                <option value="other">Other</option>
              </select>
            </Field>
            <Button type="submit" kind="secondary" className="w-full" busy={busy === 'create'}>
              Create and get a code
            </Button>
          </form>
        </Card>
      </div>
    </div>
  )
}
