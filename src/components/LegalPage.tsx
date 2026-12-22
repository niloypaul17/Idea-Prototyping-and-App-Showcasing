// The shared frame for the two public legal pages, /terms and /privacy: back button, title, date, a
// short intro, the sections, and a link across to the other page. Plain words, no legal claims we
// can't keep.
import type { ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import { ArrowLeft } from 'lucide-react'
import { Backdrop } from './Backdrop'
import { Footer } from './Footer'
import { LEGAL_UPDATED, SUPPORT_EMAIL } from '../lib/site'
import { t } from '../lib/i18n'

type Props = { title: string; intro: ReactNode; other: { to: string; label: string }; children: ReactNode }

export function LegalPage({ title, intro, other, children }: Props) {
  const navigate = useNavigate()
  return (
    <div className="mx-auto min-h-dvh w-full max-w-[480px] pb-12 md:max-w-[720px] md:pt-6">
      <Backdrop live={false} />
      <header className="flex items-center gap-2 px-2 pt-3">
        <button
          onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/welcome'))}
          className="flex size-11 items-center justify-center rounded-[10px] text-ink-700 hover:bg-ink-100"
          aria-label={t('Back')}
        >
          <ArrowLeft size={20} strokeWidth={1.5} />
        </button>
      </header>
      <main className="rise-in space-y-7 px-4">
        <section>
          <h1 className="text-[26px] font-semibold leading-8 tracking-tight text-ink-950">{title}</h1>
          <p className="mt-1 text-sm text-ink-500">{t('Last updated')} {LEGAL_UPDATED}</p>
          <p className="mt-3 text-[15px] leading-6 text-ink-700">{intro}</p>
        </section>
        {children}
        <p className="text-[15px] text-ink-700">
          {t('See also:')}{' '}
          <Link to={other.to} replace className="font-medium text-accent-strong hover:underline">
            {t(other.label)}
          </Link>
        </p>
      </main>
      <Footer />
    </div>
  )
}

export function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="text-[17px] font-semibold text-ink-950">{title}</h2>
      <ul className="mt-2 list-disc space-y-1.5 pl-5 text-[15px] leading-6 text-ink-700 marker:text-ink-300">
        {children}
      </ul>
    </section>
  )
}

export const ContactLink = () => (
  <a href={`mailto:${SUPPORT_EMAIL}`} className="font-medium text-accent-strong hover:underline">
    {SUPPORT_EMAIL}
  </a>
)
