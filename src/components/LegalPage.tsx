// The shared frame for the two public legal pages, /terms and /privacy: back button, title, date, a
// short intro, the sections, and a link across to the other page. Plain words, no legal claims we
// can't keep.
import type { ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import { ArrowLeft, ScrollText } from 'lucide-react'
import { Backdrop } from './Backdrop'
import { Footer } from './Footer'
import { PageHeader } from './ui'
import { LEGAL_UPDATED, SUPPORT_EMAIL } from '../lib/site'
import { getLang, locale, t } from '../lib/i18n'

type Props = { title: string; intro: ReactNode; other: { to: string; label: string }; children: ReactNode }

export function LegalPage({ title, intro, other, children }: Props) {
  const navigate = useNavigate()
  return (
    <div className="mx-auto min-h-dvh w-full max-w-[480px] pb-12 md:max-w-[720px] md:pt-6">
      <Backdrop live={false} />
      <PageHeader
        title={title}
        subtitle={`${t('Last updated')} ${new Date(LEGAL_UPDATED).toLocaleDateString(locale(), { day: 'numeric', month: 'long', year: 'numeric' })}`}
        icon={ScrollText}
        action={
          <button type="button" onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/welcome'))}>
            <ArrowLeft size={18} aria-hidden /> {t('Back')}
          </button>
        }
      />
      <main className="rise-in space-y-7 px-4">
        <section>
          <p className="text-base leading-6 text-ink-700">{intro}</p>
          {getLang() === 'bn' && <p className="mt-2 text-sm text-ink-700">{t('This is a translation. If the two differ, the English version counts.')}</p>}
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
      <ul className="mt-2 list-disc space-y-1.5 pl-5 text-base leading-6 text-ink-700 marker:text-ink-300">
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
