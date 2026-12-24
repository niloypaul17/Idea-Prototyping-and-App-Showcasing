// 404: a link that leads nowhere (a typo, an old link or a deleted post).
import { Link, useLocation } from 'react-router'
import { Compass, Home } from 'lucide-react'
import { Backdrop } from '../components/Backdrop'
import { Footer } from '../components/Footer'
import { BackButton } from '../components/ui'
import { PetalBadge } from '../components/PetalBadge'
import { t } from '../lib/i18n'

export default function NotFound() {
  const { pathname } = useLocation()
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[520px] flex-col px-4 pt-[max(24px,env(safe-area-inset-top))] pb-[max(16px,env(safe-area-inset-bottom))]">
      <Backdrop live={false} />
      <BackButton className="-ml-2 text-ink-700 hover:bg-ink-100" />
      <main className="flex flex-1 flex-col items-center justify-center text-center">
        <PetalBadge icon={Compass} size={112} className="sec-help" />
        <p className="mt-5 font-mono text-sm tracking-widest text-ink-500">404</p>
        <h1 className="mt-1 text-[26px] font-semibold leading-8 tracking-tight text-ink-950">{t('This page took another road')}</h1>
        <p className="mt-2 max-w-[34ch] text-base leading-6 text-ink-700">
          {t('Nothing lives at')} <span className="break-all font-mono text-sm text-ink-900">{pathname}</span>{t('. The link may be old or mistyped.')}
        </p>
        <Link to="/" className="btn-primary mt-6 h-12 rounded-[12px] px-6">
          <Home size={18} strokeWidth={1.8} /> {t('Go to Home')}
        </Link>
      </main>
      <Footer />
    </div>
  )
}
