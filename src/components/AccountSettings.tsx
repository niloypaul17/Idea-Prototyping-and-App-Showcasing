// Settings parts for the account: private details (birth date, mobile, city),
// password, email (with a code), CV, and email updates.
import { DateBoxes } from './DateBoxes'
import { useRef, useState, type FormEvent } from 'react'
import { FileText, Trash2, Upload } from 'lucide-react'
import { useSession } from '../hooks/useSession'
import { supabase, errorText } from '../lib/supabase'
import { useCities } from '../lib/places'
import { authError, signInWithEmail } from '../lib/auth'
import {
  TERMS_VERSION,
  checkBirthDate,
  checkCity,
  checkEmail,
  checkPhone,
  fullPhone,
  phoneDigits,
} from '../lib/validate'
import { NewPasswordForm } from '../pages/ResetPassword'
import { Button, Card, Notice } from './ui'
import { CodeEntry } from './CodeEntry'
import { CityInput, FormField, PasswordInput, PhoneInput, fieldInput, useTouched } from './form'
import { t } from '../lib/i18n'

/** Birth date, mobile and city: private, editable, checked like at sign-up. */
export function PrivateDetails() {
  const { privateProfile, profile, refresh } = useSession()
  const cities = useCities()
  const [birth, setBirth] = useState(privateProfile?.birth_date ?? '')
  const [phone, setPhone] = useState(phoneDigits(privateProfile?.phone ?? ''))
  const [city, setCity] = useState(privateProfile?.city ?? '')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const { touched, touch } = useTouched<'birth' | 'phone' | 'city'>()
  const errors = {
    birth: checkBirthDate(birth),
    phone: checkPhone(phone),
    city: cities.length ? checkCity(city, cities) : '',
  }
  const changed =
    birth !== (privateProfile?.birth_date ?? '') ||
    fullPhone(phone) !== (privateProfile?.phone ?? '') ||
    city !== (privateProfile?.city ?? '')
  const ready = changed && !errors.birth && !errors.phone && !errors.city

  async function save(e: FormEvent) {
    e.preventDefault()
    if (!ready || !profile) return
    setBusy(true)
    setMsg(null)
    const { error } = await supabase.rpc('save_private_profile', {
      p_full_name: profile.full_name,
      p_birth_date: birth,
      p_phone: fullPhone(phone),
      p_city: city,
      p_terms_version: privateProfile?.terms_version ?? TERMS_VERSION,
    })
    setBusy(false)
    if (error) return setMsg({ ok: false, text: errorText(error) })
    await refresh()
    setMsg({ ok: true, text: 'Saved.' })
  }

  return (
    <Card className="scroll-mt-24 p-4">
      <form id="private" className="space-y-4" onSubmit={save} noValidate>
        <p className="text-xs leading-4 text-ink-500">{t('Only you can see these. Your mobile helps the people you meet reach you.')}</p>
        <FormField label={t('Date of birth')} error={errors.birth} show={Boolean(touched.birth)}>
          {({ id, describedBy, invalid }) => (
            <DateBoxes id={id} describedBy={describedBy} invalid={invalid} label={t('Date of birth')} birthday className={fieldInput} value={birth} onChange={setBirth} onBlur={() => touch('birth')} />
          )}
        </FormField>
        <FormField label={t('Mobile number')} error={errors.phone} show={Boolean(touched.phone)}>
          {({ id, describedBy, invalid }) => (
            <PhoneInput id={id} aria-describedby={describedBy} invalid={invalid} digits={phone} onDigits={setPhone} onBlur={() => touch('phone')} />
          )}
        </FormField>
        <FormField label={t('City (optional)')} error={errors.city} show={Boolean(touched.city)}>
          {({ id, describedBy, invalid }) => (
            <CityInput id={id} describedBy={describedBy} invalid={invalid} value={city} onChange={setCity} options={cities} onBlur={() => touch('city')} />
          )}
        </FormField>
        {msg && <Notice tone={msg.ok ? 'info' : 'error'}>{msg.text}</Notice>}
        <Button type="submit" className="w-full" busy={busy} disabled={!ready}>
          {t('Save details')}
        </Button>
      </form>
    </Card>
  )
}

/** Change password: confirm the current one first (people who signed up with Google just set one). */
export function ChangePassword() {
  const { session } = useSession()
  const hasPassword = (session?.user.identities ?? []).some((i) => i.provider === 'email')
  const [step, setStep] = useState<'closed' | 'current' | 'new'>('closed')
  const [current, setCurrent] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  if (step === 'closed')
    return (
      <Button kind="secondary" className="w-full" onClick={() => setStep(hasPassword ? 'current' : 'new')}>
        {hasPassword ? t('Change password') : t('Set a password')}
      </Button>
    )

  return (
    <Card className="p-4">
      {step === 'current' ? (
        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault()
            setBusy(true)
            setError('')
            const r = await signInWithEmail(session?.user.email ?? '', current)
            setBusy(false)
            if (r.error) return setError(t('That is not your current password. Try again.'))
            setStep('new')
          }}
        >
          <FormField label={t('Current password')} error="" show={false}>
            {({ id }) => (
              <PasswordInput id={id} autoComplete="current-password" autoFocus value={current} onChange={setCurrent} />
            )}
          </FormField>
          {error && <Notice>{error}</Notice>}
          <div className="grid grid-cols-2 gap-2">
            <Button kind="secondary" type="button" onClick={() => setStep('closed')}>{t('Cancel')}</Button>
            <Button type="submit" busy={busy} disabled={!current}>{t('Next')}</Button>
          </div>
        </form>
      ) : (
        <NewPasswordForm onDone={() => setStep('closed')} />
      )}
    </Card>
  )
}

/** Change email: a code goes to the new address and one to the current address (both must match,
 *  so nobody can move your account to their email). The change happens after both. */
export function ChangeEmail() {
  const { session, refresh } = useSession()
  const [open, setOpen] = useState(false)
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState<false | 'new' | 'old'>(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const { touched, touch } = useTouched<'email'>()
  const err = checkEmail(email) || (email.trim().toLowerCase() === session?.user.email ? 'This is already your email.' : '')

  const send = async () => {
    const { error } = await supabase.auth.updateUser({ email: email.trim().toLowerCase() })
    return error ? authError(error) : ''
  }

  if (!open)
    return (
      <Button kind="secondary" className="w-full" onClick={() => setOpen(true)}>
        {t('Change email')}
      </Button>
    )

  if (sent) {
    const target = sent === 'new' ? email.trim().toLowerCase() : (session?.user.email ?? '')
    return (
      <CodeEntry
        key={sent}
        title={sent === 'new' ? t('Code from your new email') : t('Code from your current email')}
        email={target}
        verify={async (code) => {
          const { error } = await supabase.auth.verifyOtp({ email: target, token: code, type: 'email_change' })
          return error ? authError(error) : ''
        }}
        resend={send}
        onDone={async () => {
          const { data } = await supabase.auth.getUser()
          if (sent === 'new' && data.user?.email !== email.trim().toLowerCase()) return setSent('old')
          void refresh()
          setOpen(false)
          setSent(false)
        }}
      />
    )
  }

  return (
    <Card className="p-4">
      <form
        className="space-y-4"
        noValidate
        onSubmit={async (e) => {
          e.preventDefault()
          touch('email')
          if (err) return
          setBusy(true)
          setError('')
          const e2 = await send()
          setBusy(false)
          if (e2) return setError(e2)
          setSent('new')
        }}
      >
        <FormField label={t('New email')} error={err} show={Boolean(touched.email)}>
          {({ id, describedBy, invalid }) => (
            <input id={id} aria-describedby={describedBy} aria-invalid={invalid || undefined} className={fieldInput}
              type="email" inputMode="email" autoComplete="email" autoCapitalize="none" autoFocus
              value={email} onChange={(e) => setEmail(e.target.value)} onBlur={() => touch('email')} />
          )}
        </FormField>
        {error && <Notice>{error}</Notice>}
        <div className="grid grid-cols-2 gap-2">
          <Button kind="secondary" type="button" onClick={() => setOpen(false)}>{t('Cancel')}</Button>
          <Button type="submit" busy={busy} disabled={Boolean(err)}>{t('Send code')}</Button>
        </div>
      </form>
    </Card>
  )
}

/** My CV (PDF, 2 MB): kept privately, so applying for a job is one tap. */
export function MyCv() {
  const { session, privateProfile, refresh } = useSession()
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const path = `profile/${session?.user.id}.pdf`
  const has = Boolean(privateProfile?.cv_path)

  async function upload(file: File) {
    setError('')
    if (file.type !== 'application/pdf') return setError(t('The CV must be a PDF file.'))
    if (file.size > 2 * 1024 * 1024) return setError(t('The CV is larger than 2 MB. Save a smaller PDF.'))
    // a real PDF starts with %PDF
    const head = new TextDecoder().decode(await file.slice(0, 5).arrayBuffer())
    if (head !== '%PDF-') return setError(t('This file is not a real PDF.'))
    setBusy(true)
    const { error } = await supabase.storage.from('cvs').upload(path, file, { upsert: true, contentType: 'application/pdf' })
    if (error) {
      setBusy(false)
      return setError(errorText(error))
    }
    const { error: saveError } = await supabase.rpc('set_profile_cv', { p_has: true })
    if (saveError) setError(errorText(saveError))
    await refresh()
    setBusy(false)
  }

  async function open() {
    const { data } = await supabase.storage.from('cvs').createSignedUrl(path, 60)
    if (data?.signedUrl) window.open(data.signedUrl, '_blank', 'noopener')
  }

  async function remove() {
    setBusy(true)
    setError('')
    const { error } = await supabase.storage.from('cvs').remove([path])
    if (error) {
      setBusy(false)
      return setError(errorText(error))
    }
    const { error: saveError } = await supabase.rpc('set_profile_cv', { p_has: false })
    if (saveError) setError(errorText(saveError))
    await refresh()
    setBusy(false)
  }

  return (
    <Card className="p-4">
      <div className="flex items-center gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-[12px] bg-accent-tint text-accent-strong">
          <FileText size={19} strokeWidth={1.7} aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-ink-900">{has ? t('Your CV is saved') : t('Add your CV')}</p>
          <p className="text-xs leading-4 text-ink-500">{t('PDF, up to 2 MB. Apply for jobs with one tap. Only people you apply to see it.')}</p>
        </div>
      </div>
      <input ref={input} type="file" accept="application/pdf" hidden onChange={(e) => {
        const f = e.target.files?.[0]
        if (f) void upload(f)
        e.target.value = ''
      }} />
      {error && <div className="mt-3"><Notice>{error}</Notice></div>}
      <div className={`mt-3 grid gap-2 ${has ? 'grid-cols-3' : 'grid-cols-1'}`}>
        {has && <Button kind="secondary" onClick={() => void open()}>{t('Open')}</Button>}
        <Button kind={has ? 'secondary' : 'primary'} busy={busy} onClick={() => input.current?.click()}>
          <Upload size={16} strokeWidth={1.8} /> {has ? t('Replace') : t('Upload PDF')}
        </Button>
        {has && (
          <Button kind="danger" disabled={busy} onClick={() => void remove()} aria-label={t('Remove CV')}>
            <Trash2 size={16} strokeWidth={1.8} /> {t('Remove')}
          </Button>
        )}
      </div>
    </Card>
  )
}

/** Email updates on or off (codes are always sent: you asked for them). */
export function EmailUpdates() {
  const { privateProfile, refresh } = useSession()
  const [on, setOn] = useState(privateProfile?.email_updates ?? true)
  return (
    <Card className="flex items-center gap-3 p-4" >
      <div id="emails" className="min-w-0 flex-1">
        <p className="text-sm font-medium text-ink-900">{t('Email updates')}</p>
        <p className="text-xs leading-4 text-ink-500">{t('Important account news. Sign-in codes always arrive.')}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label={t('Email updates')}
        className={`switch ${on ? 'is-on' : ''}`}
        onClick={async () => {
          setOn(!on)
          const { error } = await supabase.rpc('set_email_updates', { p_on: !on })
          if (error) setOn(on) // not saved: flip the switch back
          void refresh()
        }}
      >
        <span />
      </button>
    </Card>
  )
}
