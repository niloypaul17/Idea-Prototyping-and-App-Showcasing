// Contact: a form saved for the Haatmilao team (send_contact_message), plus email and phone.
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { ArrowLeft, CheckCircle2, Mail, Phone } from 'lucide-react'
import { useSession } from '../hooks/useSession'
import { supabase, errorText } from '../lib/supabase'
import { checkEmail, checkName } from '../lib/validate'
import { SUPPORT_EMAIL, SUPPORT_PHONE, SUPPORT_PHONE_LABEL } from '../lib/site'
import { Backdrop } from '../components/Backdrop'
import { Footer } from '../components/Footer'
import { Button, Card, Notice } from '../components/ui'
import { FormField, fieldInput, useTouched } from '../components/form'
import { t } from '../lib/i18n'

const TOPICS = [
  ['question', 'A question'],
  ['problem', 'Something is not working'],
  ['idea', 'An idea'],
  ['privacy', 'My data and privacy'],
  ['other', 'Something else'],
] as const

export default function Contact() {
  const { session, profile } = useSession()
  const [name, setName] = useState(profile?.full_name ?? '')
  const [email, setEmail] = useState(session?.user.email ?? '')
  const [topic, setTopic] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [sent, setSent] = useState(false)
  const { touched, touch } = useTouched<'name' | 'email' | 'topic' | 'message'>()
  const errors = {
    name: checkName(name),
    email: checkEmail(email),
    topic: topic ? '' : 'Pick what your message is about.',
    message:
      message.trim().length < 10
        ? 'Write a bit more: at least 10 characters.'
        : message.length > 1500
          ? 'Keep it under 1500 characters.'
          : '',
  }
  const ready = Object.values(errors).every((e) => !e)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!ready) return
    setBusy(true)
    setError('')
    const { error } = await supabase.rpc('send_contact_message', {
      p_name: name,
      p_email: email,
      p_topic: topic,
      p_message: message,
    })
    setBusy(false)
    if (error) return setError(errorText(error))
    setSent(true)
  }

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[560px] flex-col px-4 pt-[max(16px,env(safe-area-inset-top))] pb-[max(16px,env(safe-area-inset-bottom))]">
      <Backdrop live={false} />
      <header className="flex items-center gap-3">
        <Link to={session ? '/settings' : '/welcome'} className="btn-glass size-11 rounded-full p-0 text-ink-700" aria-label={t('Back')}>
          <ArrowLeft size={20} strokeWidth={1.5} />
        </Link>
        <h1 className="text-[22px] font-semibold tracking-tight text-ink-950">{t('Contact us')}</h1>
      </header>

      <main className="mt-5 flex-1 space-y-4">
        <Card className="p-4">
          <p className="text-[15px] leading-6 text-ink-700">
            {t('Questions, problems or ideas: we read every message and reply by email, usually within two days.')}
          </p>
          <div className="mt-3 flex flex-col gap-2 text-[15px]">
            <a href={`mailto:${SUPPORT_EMAIL}`} className="inline-flex items-center gap-2 font-medium text-accent-strong">
              <Mail size={17} strokeWidth={1.8} aria-hidden /> {SUPPORT_EMAIL}
            </a>
            <a href={`tel:${SUPPORT_PHONE}`} className="inline-flex items-center gap-2 font-medium text-accent-strong">
              <Phone size={17} strokeWidth={1.8} aria-hidden /> {SUPPORT_PHONE_LABEL}
            </a>
          </div>
        </Card>

        <Card className="p-4">
          {sent ? (
            <div className="rise-in flex flex-col items-center py-6 text-center" role="status">
              <CheckCircle2 size={44} strokeWidth={1.6} className="text-accent-strong" />
              <h2 className="mt-3 text-lg font-semibold text-ink-950">{t('Message sent')}</h2>
              <p className="mt-1 text-sm text-ink-500">{t('We will reply to')} {email}.</p>
            </div>
          ) : (
            <form className="space-y-4" onSubmit={submit} noValidate>
              <FormField label={t('Your name')} error={errors.name} show={Boolean(touched.name)}>
                {({ id, describedBy, invalid }) => (
                  <input id={id} aria-describedby={describedBy} aria-invalid={invalid || undefined} className={fieldInput}
                    autoComplete="name" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} onBlur={() => touch('name')} />
                )}
              </FormField>
              <FormField label={t('Your email')} error={errors.email} show={Boolean(touched.email)}>
                {({ id, describedBy, invalid }) => (
                  <input id={id} aria-describedby={describedBy} aria-invalid={invalid || undefined} className={fieldInput}
                    type="email" inputMode="email" autoComplete="email" autoCapitalize="none" maxLength={254}
                    value={email} onChange={(e) => setEmail(e.target.value)} onBlur={() => touch('email')} />
                )}
              </FormField>
              <FormField label={t('About')} error={errors.topic} show={Boolean(touched.topic)}>
                {({ id, describedBy, invalid }) => (
                  <select id={id} aria-describedby={describedBy} aria-invalid={invalid || undefined} className={fieldInput}
                    value={topic} onChange={(e) => { setTopic(e.target.value); touch('topic') }} onBlur={() => touch('topic')}>
                    <option value="" disabled>{t('Pick one')}</option>
                    {TOPICS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                  </select>
                )}
              </FormField>
              <FormField label={t('Message')} error={errors.message} show={Boolean(touched.message)}
                hint={<span className="tabular-nums">{message.length} / 1500</span>}>
                {({ id, describedBy, invalid }) => (
                  <textarea id={id} aria-describedby={describedBy} aria-invalid={invalid || undefined}
                    className={`${fieldInput} h-36 resize-none py-2.5`} maxLength={1500}
                    value={message} onChange={(e) => setMessage(e.target.value)} onBlur={() => touch('message')} />
                )}
              </FormField>
              {error && <Notice>{error}</Notice>}
              <Button type="submit" className="h-12 w-full" busy={busy} disabled={!ready}>{t('Send message')}</Button>
            </form>
          )}
        </Card>
      </main>
      <Footer />
    </div>
  )
}
