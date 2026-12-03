import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { supabase } from '../lib/supabase'
import { useSession } from '../hooks/useSession'
import { timeAgo } from '../lib/format'
import { Card, EmptyState, PageHeader, Spinner } from '../components/ui'
import { StreakHistoryCard } from '../components/StreakCard'
import type { LedgerRow } from '../types'

const KIND_LABEL: Record<LedgerRow['kind'], string> = {
  welcome: 'Welcome',
  hold: 'Spent on a request',
  refund: 'Returned',
  earn: 'Earned',
  bonus_day: 'Streak bonus',
  bonus_week: 'Weekly bonus',
  tour: 'Completed tour',
}

// Time-credit wallet: the balance, the helping streak with its 12-week history, and every movement
// straight from the ledger table.
export default function Wallet() {
  const { profile } = useSession()
  const [rows, setRows] = useState<LedgerRow[] | null>(null)

  useEffect(() => {
    supabase
      .from('credit_ledger')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(50)
      .then(({ data }) => setRows(data ?? []))
  }, [profile?.credits])

  const held = (rows ?? []).filter((r) => r.kind === 'hold').length

  return (
    <div className="page md:pt-4">
      <PageHeader title="Credits" subtitle="1 credit = 15 minutes of help. Never money." />
      <div className="rise-in space-y-4 px-4 pb-8">
        <Card className="p-5">
          <p className="text-sm text-ink-500">Balance</p>
          <p className="mt-1 font-mono text-[44px] font-medium leading-none tabular-nums text-ink-950">
            {profile?.credits ?? 0}
          </p>
          <p className="mt-3 text-sm leading-5 text-ink-500">
            Earn credits by helping. Spend them when you ask. When someone accepts your request, the
            credits are held, and they move only after the QR handshake.
          </p>
        </Card>

        {/* the streak and its history (the streak chip and Home's streak card open this page) */}
        <StreakHistoryCard />

        <section>
          <p className="mb-2 text-[13px] font-medium text-ink-700">History</p>
          {rows === null ? (
            <Spinner />
          ) : rows.length === 0 ? (
            <EmptyState title="No movements yet" />
          ) : (
            <Card className="divide-y divide-ink-900/8">
              {rows.map((r) => (
                <div key={r.id} className="flex items-center gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-ink-950">{KIND_LABEL[r.kind]}</p>
                    <p className="truncate text-xs text-ink-500">
                      {r.post_id ? (
                        <Link to={`/post/${r.post_id}`} className="hover:underline">
                          {r.note}
                        </Link>
                      ) : (
                        r.note
                      )}{' '}
                      · {timeAgo(r.created_at)}
                    </p>
                  </div>
                  <span
                    className={`font-mono text-[15px] font-medium tabular-nums ${r.amount > 0 ? 'text-accent-strong' : 'text-ink-700'}`}
                  >
                    {r.amount > 0 ? '+' : '−'}
                    {Math.abs(r.amount)}
                  </span>
                </div>
              ))}
            </Card>
          )}
          {held > 0 && (
            <p className="mt-2 text-xs text-ink-500">
              If a help is cancelled, the spent credits come back to you.
            </p>
          )}
        </section>
      </div>
    </div>
  )
}
