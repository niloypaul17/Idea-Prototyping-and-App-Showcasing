// The sign-up form. Email sign-up asks for everything; after Google the name and email come from
// the Google account (details are added later in Settings).
// The button stays off until every field is valid. Errors show after you leave a field.
import { DateBoxes } from './DateBoxes'
import { useState, type FormEvent } from 'react'
import { useCities } from '../lib/places'
import {
  TERMS_VERSION,
  checkBirthDate,
  checkCity,
  checkConfirm,
  checkEmail,
  checkName,
  checkPassword,
  checkPhone,
  fullPhone,
  MIN_AGE,
} from '../lib/validate'
import { Button, Notice } from './ui'
import {
  CityInput,
  FormField,
  PasswordInput,
  PhoneInput,
  StrengthMeter,
  TermsCheck,
  fieldInput,
  useTouched,
} from './form'
import { t } from '../lib/i18n'

export interface RegistrationValues {
  fullName: string
  email: string
  password: string
  birthDate: string
  phone: string // +8801XXXXXXXXX
  city: string
  termsVersion: string
}

// Phones show the form in two short parts: the account, then the person (PhoneAuth.tsx). The page holds these,
// because its Google button needs the ticked box too.
export type Pager = {
  part: 1 | 2
  setPart: (p: 1 | 2) => void
  agreed: boolean
  setAgreed: (v: boolean) => void
}

type Key = 'name' | 'email' | 'password' | 'confirm' | 'birth' | 'phone' | 'city' | 'terms'

export function RegistrationForm({
  withEmail,
  initialName = '',
  lockedEmail,
  submitLabel,
  pager,
  onSubmit,
}: {
  /** email sign-up: email + password fields too */
  withEmail: boolean
  initialName?: string
  /** shown read-only (the Google account's email) */
  lockedEmail?: string
  submitLabel: string
  pager?: Pager
  /** returns '' on success, otherwise a message to show */
  onSubmit: (v: RegistrationValues) => Promise<string>
}) {
  const cities = useCities()
  const [name, setName] = useState(initialName)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [birth, setBirth] = useState('')
  const [phone, setPhone] = useState('')
  const [city, setCity] = useState('')
  const [ownTerms, setOwnTerms] = useState(false)
  const terms = pager?.agreed ?? ownTerms
  const setTerms = pager?.setAgreed ?? setOwnTerms
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const { touched, touch } = useTouched<Key>()

  const errors: Record<Key, string> = {
    name: checkName(name),
    email: withEmail ? checkEmail(email) : '',
    password: withEmail ? checkPassword(password) : '',
    confirm: withEmail ? checkConfirm(password, confirm) : '',
    birth: checkBirthDate(birth),
    phone: checkPhone(phone),
    city: !city.trim() ? '' : cities.length ? checkCity(city, cities) : 'Loading the city list...',
    terms: terms ? '' : 'Tick the box to accept the Terms and Conditions and the Privacy Policy.',
  }
  const first = pager?.part !== 2 // the account fields show
  const second = pager?.part !== 1 // the personal fields show
  const half = pager?.part === 1
  const ready = half
    ? !(errors.name || errors.email || errors.password || errors.confirm || errors.terms)
    : Object.values(errors).every((e) => !e)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!ready || busy) return
    if (half) {
      pager?.setPart(2)
      return window.scrollTo(0, 0)
    }
    setBusy(true)
    setError('')
    const err = await onSubmit({
      fullName: name.trim().replace(/\s+/g, ' '),
      email: email.trim().toLowerCase(),
      password,
      birthDate: birth,
      phone: fullPhone(phone),
      city,
      termsVersion: TERMS_VERSION,
    })
    setBusy(false)
    if (err) setError(err)
  }

  return (
    <form className="space-y-4" onSubmit={submit} noValidate>
      {first && (
        <>
          <FormField label={t('Full name')} error={errors.name} show={Boolean(touched.name)}>
            {({ id, describedBy, invalid }) => (
              <input
                id={id}
                aria-describedby={describedBy}
                aria-invalid={invalid || undefined}
                className={fieldInput}
                autoComplete="name"
                maxLength={60}
                value={name}
                onChange={(e) => setName(e.target.value)}
                onBlur={() => touch('name')}
              />
            )}
          </FormField>

          {lockedEmail && (
            <div>
              <span className="mb-1.5 block text-[13px] font-medium text-ink-700">{t('Email')}</span>
              <div className={`${fieldInput} flex items-center text-ink-500`}>{lockedEmail}</div>
            </div>
          )}

          {withEmail && (
            <FormField label={t('Email')} error={errors.email} show={Boolean(touched.email)}>
              {({ id, describedBy, invalid }) => (
                <input
                  id={id}
                  aria-describedby={describedBy}
                  aria-invalid={invalid || undefined}
                  className={fieldInput}
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  autoCapitalize="none"
                  spellCheck={false}
                  maxLength={254}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  onBlur={() => touch('email')}
                />
              )}
            </FormField>
          )}
        </>
      )}

      {second && (
        <>
          <FormField
            label={t('Date of birth')}
            error={errors.birth}
            show={Boolean(touched.birth)}
            hint={t('You must be {MIN_AGE} or older.', { MIN_AGE })}
          >
            {({ id, describedBy, invalid }) => (
              <DateBoxes
                id={id}
                describedBy={describedBy}
                invalid={invalid}
                label={t('Date of birth')}
                birthday
                className={fieldInput}
                value={birth}
                onChange={setBirth}
                onBlur={() => touch('birth')}
              />
            )}
          </FormField>

          <FormField
            label={t('Mobile number')}
            error={errors.phone}
            show={Boolean(touched.phone)}
            hint={t('Bangladeshi mobile: 13 to 19 then 8 digits.')}
          >
            {({ id, describedBy, invalid }) => (
              <PhoneInput
                id={id}
                aria-describedby={describedBy}
                invalid={invalid}
                digits={phone}
                onDigits={setPhone}
                onBlur={() => touch('phone')}
              />
            )}
          </FormField>

          <FormField label={t('City (optional)')} error={errors.city} show={Boolean(touched.city)}>
            {({ id, describedBy, invalid }) => (
              <CityInput
                id={id}
                describedBy={describedBy}
                invalid={invalid}
                value={city}
                onChange={setCity}
                options={cities}
                onBlur={() => touch('city')}
              />
            )}
          </FormField>
        </>
      )}

      {withEmail && first && (
        <>
          <FormField
            label={t('Password')}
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
                maxLength={72}
                value={password}
                onChange={setPassword}
                onBlur={() => touch('password')}
              />
            )}
          </FormField>
          <FormField
            label={t('Confirm password')}
            error={errors.confirm}
            show={Boolean(touched.confirm)}
          >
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
        </>
      )}

      {first && (
        <TermsCheck
          checked={terms}
          onChange={(v) => {
            setTerms(v)
            touch('terms')
          }}
          error={errors.terms}
          show={Boolean(touched.terms)}
        />
      )}

      {error && <Notice>{error}</Notice>}
      <Button type="submit" className="h-12 w-full rounded-[10px]" busy={busy} disabled={!ready}>
        {half ? t('Continue') : submitLabel}
      </Button>
      {!ready && (
        <p className="text-center text-xs text-ink-500">{t('Fill in every field to continue.')}</p>
      )}
    </form>
  )
}
