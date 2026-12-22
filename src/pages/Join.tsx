import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { ArrowLeft, Users } from 'lucide-react'
import { supabase, errorText } from '../lib/supabase'
import { afterLoginPath } from '../lib/afterLogin'
import { currentPosition } from '../lib/geo'
import { checkOptional } from '../lib/feed'
import { useSession } from '../hooks/useSession'
import { Button, Card, Field, Notice, PageHeader, inputClass } from '../components/ui'
import { Backdrop } from '../components/Backdrop'
import { t } from '../lib/i18n'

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
        icon={Users}
        title={circles.length ? t('Communities') : t('Join a community')}
        subtitle={t('Your campus, area or group')}
        action={
          // a first-time member has nowhere to go back to: they need a community first
          circles.length > 0 && (
            <Button kind="secondary" className="h-11! shrink-0 px-3! text-sm!" onClick={() => (window.history.state?.idx > 0 ? navigate(-1) : navigate('/'))}>
              <ArrowLeft size={16} aria-hidden /> {t('Back')}
            </Button>
          )
        }
      />
      <div className="rise-in space-y-4 px-4 md:px-6">
        {error && <Notice>{error}</Notice>}
        <Card className="p-4">
          <form onSubmit={join} className="space-y-3">
            <Field label={t('Community code')} hint={t('AIUB students: use AIUB26')}>
              <input
                className={`${inputClass} font-mono uppercase tracking-widest`}
                required
                maxLength={12}
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder={t('AIUB26')}
              />
            </Field>
            <Button type="submit" className="w-full" busy={busy === 'join'}>
              {t('Join community')}
            </Button>
          </form>
        </Card>

        <Card className="p-4">
          <form onSubmit={create} className="space-y-3">
            <p className="text-[15px] font-medium text-ink-950">{t('Start a new community')}</p>
            <Field label={t('Name')}>
              <input
                className={inputClass}
                required
                minLength={2}
                maxLength={60}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={t('Hall 2 residents')}
              />
            </Field>
            <Field label={t('Type')}>
              <select className={inputClass} value={kind} onChange={(e) => setKind(e.target.value)}>
                <option value="campus">{t('Campus')}</option>
                <option value="office">{t('Office')}</option>
                <option value="neighbourhood">{t('Neighbourhood')}</option>
                <option value="club">{t('Club')}</option>
                {games && <option value="game">{t('Game community')}</option>}
                <option value="trip">{t('Trip group')}</option>
                <option value="other">{t('Other')}</option>
              </select>
            </Field>
            <Button type="submit" kind="secondary" className="w-full" busy={busy === 'create'}>
              {t('Create and get a code')}
            </Button>
          </form>
        </Card>
      </div>
    </div>
  )
}
