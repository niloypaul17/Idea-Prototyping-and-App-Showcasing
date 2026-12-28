import { NeedCommunity } from '../components/NeedCommunity'
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router'
import { supabase, errorText } from '../lib/supabase'
import { useSession } from '../hooks/useSession'
import { useStreak } from '../hooks/useStreak'
import { timeAgo } from '../lib/format'
import { Card, EmptyState, LoadFailed, PageHeader, Spinner } from '../components/ui'
import { StreakCard, StreakHistoryCard } from '../components/StreakCard'
import { BadgeRow, KudosBoard, KudosCards, TrustCard, useKudos, useTrust } from '../components/KudosParts'
import type { LedgerRow } from '../types'
import { num, t } from '../lib/i18n'

const KIND_LABEL: Record<LedgerRow['kind'], string> = {
  welcome: 'Welcome',
  hold: 'Earlier',
  refund: 'Earlier',
  earn: 'Helped',
  bonus_day: 'Streak bonus',
  bonus_week: 'Weekly bonus',
  tour: 'Completed tour',
}

// Shabash points and trust (the page behind /wallet): your Shabash points, your trust level, thank-you cards you
// received, this week's board, the helping streak, and everything you earned.
export default function Wallet() {
  const { profile, circle, session } = useSession()
  const [rows, setRows] = useState<LedgerRow[] | null>(null)
  const trust = useTrust()
  const kudos = useKudos(session?.user.id)
  const streak = useStreak()

  const [error, setError] = useState('')
  const load = useCallback(() => {
    setError('')
    supabase
      .from('credit_ledger')
      .select('*')
      .gt('amount', 0)
      .order('created_at', { ascending: false })
      .limit(50)
      .then(({ data, error: e }) => (e ? setError(errorText(e)) : setRows(data)))
  }, [])
  useEffect(load, [load, profile?.credits])

  return (
    <div className="page-wide md:pt-4">
      <PageHeader title={t('Shabash points')} subtitle={t('Thanks, trust and streaks. Never money.')} />
      <div className="rise-in space-y-4 px-4 pb-8 md:px-6">
        <Card className="p-4">
          <p className="text-sm text-ink-500">{t('Your Shabash points')}</p>
          <p className="mt-1 text-[44px] font-medium leading-none tabular-nums text-ink-950">{num(profile?.credits ?? 0)}</p>
          <p className="mt-4 text-sm leading-5 text-ink-500">
            {t('You earn them by helping, and nothing is ever spent. Asking is always free.')}
          </p>
        </Card>

        <TrustCard progress={trust} />

        <Card className="space-y-4 p-4">
          <p className="text-sm font-medium text-ink-950">{t('Thank-you cards')}</p>
          <KudosCards data={kudos} />
          <BadgeRow
            helps={profile?.helps_given ?? 0}
            kudos={kudos?.total ?? 0}
            level={trust?.level ?? 0}
            bestStreak={streak?.streak ?? 0}
          />
        </Card>

        <Card className="space-y-2 p-4">
          <p className="text-sm font-medium text-ink-950">{t('Most thanked this week')}{circle ? t(' in {name}', { name: circle.name }) : ''}</p>
          <NeedCommunity />
          <KudosBoard circleId={circle?.id} />
        </Card>

        <StreakCard />
        <StreakHistoryCard />

        <section>
          <p className="mb-2 text-sm font-medium text-ink-700">{t('What you earned')}</p>
          {error && <LoadFailed error={error} again={load} />}
          {rows === null ? (
            !error && <Spinner />
          ) : rows.length === 0 ? (
            <EmptyState title={t('Nothing yet')} />
          ) : (
            <Card className="divide-y divide-ink-900/8">
              {rows.map((r) => (
                <div key={r.id} className="flex items-center gap-2 px-4 py-4">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-ink-950">{t(KIND_LABEL[r.kind])}</p>
                    <p className="truncate text-xs text-ink-500">
                      {r.post_id ? (
                        <Link to={`/post/${r.post_id}`} className="hover:underline">
                          {t(r.note)}
                        </Link>
                      ) : (
                        t(r.note)
                      )}{' '}
                      · {timeAgo(r.created_at)}
                    </p>
                  </div>
                  <span className="text-sm font-medium tabular-nums text-accent-strong">+{num(r.amount)}</span>
                </div>
              ))}
            </Card>
          )}
        </section>
      </div>
    </div>
  )
}
