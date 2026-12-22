// Active now: everything you're part of that is still going on (helps, relay legs, tours), the
// things that need you first. Data: useActive (loaded once in AppShell), rules: src/lib/active.ts.
import { Link } from 'react-router'
import { ChevronRight, HandHeart, Mountain, Package } from 'lucide-react'
import { ScanGlyph } from '../components/NowGlyphs'
import { useActive } from '../hooks/useActive'
import type { ActiveKind } from '../lib/active'
import { Card, PageHeader, Spinner } from '../components/ui'
import { t } from '../lib/i18n'

const KIND_ICON: Record<ActiveKind, typeof HandHeart> = {
  help: HandHeart,
  relay: Package,
  tour: Mountain,
}

export default function Active() {
  const { items, count } = useActive()

  return (
    <div className="page-wide md:pt-4">
      <PageHeader
        title={t('Active now')}
        subtitle={
          items === null
            ? ' '
            : count === 0
              ? t('Nothing going on right now')
              : t('{count} going on · what needs you comes first', { count })
        }
      />
      <div className="rise-in space-y-4 px-4 pb-8 md:px-6">
        {items === null ? (
          <Spinner />
        ) : items.length === 0 ? (
          <Card className="p-5 text-center">
            <p className="text-[15px] font-medium text-ink-950">{t('All quiet')}</p>
            <p className="mt-1 text-sm leading-5 text-ink-500">
              {t('Helps in progress, relay legs you carry and your tours show up here.')}
            </p>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <Link to="/scan" className="btn-glass h-11 text-sm">
                <ScanGlyph size={18} />
                {t('Quick scan')}
              </Link>
              <Link to="/events" className="btn-glass h-11 text-sm">
                <Mountain size={17} strokeWidth={1.7} />
                {t('Tours')}
              </Link>
            </div>
          </Card>
        ) : (
          <Card className="divide-y divide-ink-900/8">
            {items.map((item) => {
              const Icon = KIND_ICON[item.kind]
              const now = item.rank <= 1 // needs you now: green dot
              return (
                <Link
                  key={item.id}
                  to={item.to}
                  className="flex items-center gap-3 px-4 py-3.5 hover:bg-ink-100/40"
                >
                  <span className="relative flex size-10 shrink-0 items-center justify-center rounded-[12px] bg-accent-tint text-accent-strong">
                    <Icon size={19} strokeWidth={1.6} />
                    {now && (
                      <span className="absolute -top-0.5 -right-0.5 size-2.5 rounded-full border-2 border-surface bg-coral" />
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-ink-950">
                      {item.title}
                    </span>
                    <span
                      className={`block text-xs ${now ? 'font-medium text-accent-strong' : 'text-ink-500'}`}
                    >
                      {t(item.label)}
                    </span>
                  </span>
                  <ChevronRight size={18} strokeWidth={1.5} className="shrink-0 text-ink-300" />
                </Link>
              )
            })}
          </Card>
        )}
      </div>
    </div>
  )
}
