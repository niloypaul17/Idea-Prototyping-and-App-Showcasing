// New password, after the reset code (or the reset link) proved it is you.
// Also used from Settings > Change password. Only a strong password is accepted.
import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { CheckCircle2 } from 'lucide-react'
import { setNewPassword } from '../lib/auth'
import { checkConfirm, checkPassword } from '../lib/validate'
import { Backdrop } from '../components/Backdrop'
import { LogoAssemble } from '../components/LogoAssemble'
import { BackButton, Button, Card, Notice } from '../components/ui'
import { FormField, PasswordInput, StrengthMeter, useTouched } from '../components/form'
import { t } from '../lib/i18n'

export function NewPasswordForm({ onDone, submitLabel = 'Save new password' }: { onDone: () => void; submitLabel?: string }) {
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)
  const { touched, touch } = useTouched<'password' | 'confirm'>()
  const errors = { password: checkPassword(password), confirm: checkConfirm(password, confirm) }
  const ready = !errors.password && !errors.confirm

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!ready) return
    setBusy(true)
    setError('')
    const err = await setNewPassword(password)
    setBusy(false)
    if (err) return setError(err)
    setSaved(true)
    window.setTimeout(onDone, 1200)
  }

  if (saved)
    return (
      <div className="rise-in flex flex-col items-center py-6 text-center" role="status">
        <CheckCircle2 size={44} strokeWidth={1.6} className="text-accent-strong" />
        <p className="mt-3 text-[15px] font-medium text-ink-900">{t('Your password is changed.')}</p>
      </div>
    )

  return (
    <form className="space-y-4" onSubmit={submit} noValidate>
      <FormField
        label={t('New password')}
        error={errors.password}
        show={Boolean(touched.password)}
        hint={<StrengthMeter password={password} />}
      >
        {({ id, describedBy, invalid }) => (
          <PasswordInput
            id={id}
            aria-describedby={describedBy}
            invalid={invalid}
            autoComplete="new-password"
            autoFocus
            maxLength={72}
            value={password}
            onChange={setPassword}
            onBlur={() => touch('password')}
          />
        )}
      </FormField>
      <FormField label={t('Confirm new password')} error={errors.confirm} show={Boolean(touched.confirm)}>
        {({ id, describedBy, invalid }) => (
          <PasswordInput
            id={id}
            aria-describedby={describedBy}
            invalid={invalid}
            autoComplete="new-password"
            maxLength={72}
            value={confirm}
            onChange={setConfirm}
            onBlur={() => touch('confirm')}
          />
        )}
      </FormField>
      {error && <Notice>{error}</Notice>}
      <Button type="submit" className="h-12 w-full rounded-[10px]" busy={busy} disabled={!ready}>
        {submitLabel}
      </Button>
    </form>
  )
}

export default function ResetPassword() {
  const navigate = useNavigate()
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[480px] flex-col justify-center px-4 py-10">
      <Backdrop live={false} />
      <BackButton className="absolute! left-2 top-3 text-ink-700 hover:bg-ink-100" />
      <div className="flex justify-center">
        <LogoAssemble size={52} bare />
      </div>
      <Card className="rise-in mt-6 p-5">
        <h1 className="text-[22px] font-semibold leading-7 tracking-tight text-ink-950">{t('Choose a new password')}</h1>
        <p className="mt-1 mb-4 text-sm leading-5 text-ink-500">{t('Use one you don\'t use anywhere else.')}</p>
        <NewPasswordForm onDone={() => navigate('/', { replace: true })} />
      </Card>
    </div>
  )
}
