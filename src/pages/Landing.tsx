import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { BookOpen, QrCode } from 'lucide-react'
import { Wordmark } from '../components/Logo'
import { RouteLine } from '../components/RouteLine'
import { supabase } from '../lib/supabase'

// First screen for visitors: what Haatmilao does, a live preview of a match, and two actions.
// Phone: one column. Tablet: a wider column. Laptop: headline and numbers on the left, the match preview on the right.
export default function Landing() {
  const [stats, setStats] = useState<{
    helps_done: number
    minutes_helped: number
    members: number
  } | null>(null)
  useEffect(() => {
    supabase.rpc('impact_stats').then(({ data }) => data && setStats(data))
  }, [])

  return (
    <div className="mx-auto min-h-dvh w-full max-w-[480px] bg-paper md:max-w-[640px] lg:max-w-[1120px]">
      <header className="flex items-center justify-between px-4 pt-5 lg:px-8 lg:pt-8">
        <Wordmark />
        <Link
          to="/login"
          className="rounded-[10px] px-3 py-2 text-sm font-medium text-ink-700 hover:bg-ink-100"
        >
          Sign in
        </Link>
      </header>

      <div className="lg:grid lg:min-h-[calc(100dvh-96px)] lg:grid-cols-[minmax(0,1fr)_440px] lg:items-center lg:gap-16 lg:px-4 lg:pb-16">
        <section className="rise-in px-4 pt-10 lg:pt-0">
          <h1 className="text-[32px] font-semibold leading-[38px] tracking-tight text-ink-950 lg:text-[52px] lg:leading-[56px]">
            Help from people already on your way
          </h1>
          <p className="mt-3 text-[16px] leading-6 text-ink-700 lg:mt-5 lg:max-w-[520px] lg:text-[18px] lg:leading-7">
            Haatmilao matches your request to students and commuters who are nearby or already
            heading there. You meet, scan a QR handshake, and pay in time credits, never money.
          </p>
          <div className="mt-6 flex gap-3 lg:mt-8 lg:max-w-[420px]">
            <Link
              to="/login?mode=signup"
              className="inline-flex h-12 flex-1 items-center justify-center rounded-[10px] bg-accent px-4 text-[15px] font-medium text-white hover:bg-accent-strong"
            >
              Create account
            </Link>
            <Link
              to="/about"
              className="hairline inline-flex h-12 items-center justify-center rounded-[10px] bg-white px-4 text-[15px] font-medium text-ink-900 hover:bg-ink-100"
            >
              How it works
            </Link>
          </div>
          {/* laptop only: numbers under the headline */}
          <Stats stats={stats} className="hidden lg:mt-12 lg:grid lg:max-w-[520px]" />
        </section>

        {/* Product preview: what a match looks like inside the app */}
        <section className="px-4 pt-10 lg:pt-0" aria-label="Example match">
          <div className="hairline rounded-[20px] bg-white p-4 lg:p-5">
            <div className="flex gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-[10px] bg-ink-100 text-ink-700">
                <BookOpen size={18} strokeWidth={1.5} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-xs text-ink-500">Study & skill swap · AIUB library</p>
                <p className="mt-0.5 text-[15px] font-medium leading-5 text-ink-950">
                  Help with recursion for a DS assignment
                </p>
              </div>
              <div className="text-right">
                <p className="font-mono text-[15px] font-medium tabular-nums">1</p>
                <p className="text-[11px] text-ink-500">credit</p>
              </div>
            </div>
            <div className="mt-4 rounded-2xl bg-paper p-3">
              <p className="text-sm font-medium text-ink-900">Rafi Hasan</p>
              <p className="mt-0.5 text-[13px] leading-5 text-ink-500">
                Walking from Kuril bus stop to Kuratoli gate · knows recursion
              </p>
              <div className="mt-2">
                <RouteLine minutes={8} label="passes the library" />
              </div>
            </div>
            <div className="mt-3 flex items-center gap-2 text-[13px] text-ink-500">
              <QrCode size={16} strokeWidth={1.5} />
              They meet, scan the handshake, and 1 credit moves to Rafi
            </div>
          </div>
        </section>
      </div>

      {/* phones and tablets: numbers after the preview */}
      <Stats stats={stats} className="grid px-4 pb-12 pt-6 lg:hidden" />
    </div>
  )
}

function Stats({
  stats,
  className,
}: {
  stats: { helps_done: number; minutes_helped: number; members: number } | null
  className: string
}) {
  return (
    <div className={`grid-cols-3 gap-2 text-center ${className}`}>
      {[
        ['Helps done', stats?.helps_done],
        ['Minutes given', stats?.minutes_helped],
        ['Members', stats?.members],
      ].map(([label, value]) => (
        <div key={label as string} className="rounded-2xl bg-white/60 px-2 py-3">
          <p className="font-mono text-[20px] font-medium tabular-nums text-ink-950">
            {value ?? '–'}
          </p>
          <p className="mt-0.5 text-xs text-ink-500">{label}</p>
        </div>
      ))}
    </div>
  )
}
