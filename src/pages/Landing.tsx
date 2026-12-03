import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { supabase } from '../lib/supabase'
import { Backdrop } from '../components/Backdrop'
import { LogoAssemble } from '../components/LogoAssemble'
import { FeatureRing } from '../components/FeatureRing'

// First screen for visitors: the logo builds itself (first visit only), a turning ring of feature cards,
// and two actions, over a moving background that reacts to tilt.
// Phone: one column. Laptop: logo, headline and actions on the left, the ring on the right.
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
    <div className="relative min-h-dvh overflow-x-clip">
      <Backdrop />
      <div className="mx-auto w-full max-w-[480px] md:max-w-[640px] lg:max-w-[1120px]">
        <header className="flex justify-end px-4 pt-4 lg:px-8 lg:pt-6">
          <Link to="/login" className="btn-glass h-10 rounded-full px-4 text-sm">
            Sign in
          </Link>
        </header>

        <div className="lg:grid lg:min-h-[calc(100dvh-88px)] lg:grid-cols-[minmax(0,1fr)_520px] lg:items-center lg:gap-10 lg:px-4 lg:pb-12">
          <section className="px-4 pt-1 text-center lg:pt-0 lg:text-left">
            <LogoAssemble size={60} className="lg:items-start" />
            <h1 className="rise-in mt-4 text-[28px] font-semibold leading-[34px] tracking-tight text-ink-950 [animation-delay:300ms] lg:mt-6 lg:text-[50px] lg:leading-[54px]">
              Help from people already on your way
            </h1>
            <p className="rise-in mx-auto mt-2 max-w-[340px] text-[15px] leading-[22px] text-ink-700 [animation-delay:380ms] lg:mx-0 lg:mt-4 lg:max-w-[480px] lg:text-[18px] lg:leading-7">
              Ask, and someone heading that way picks it up. You meet, scan, and pay in time
              credits, never money.
            </p>
            {/* laptop: actions and numbers under the headline */}
            <Actions className="hidden lg:mt-8 lg:flex lg:max-w-[420px]" />
            <Stats stats={stats} className="hidden lg:mt-10 lg:grid lg:max-w-[480px]" />
          </section>

          <section className="mt-3 lg:mt-0" aria-label="Features">
            <FeatureRing />
          </section>
        </div>

        {/* phones and tablets: actions and numbers after the ring */}
        <div className="px-4 pb-10 pt-5 lg:hidden">
          <Actions className="flex" />
          <Stats stats={stats} className="mt-5 grid" />
        </div>
      </div>
    </div>
  )
}

function Actions({ className }: { className: string }) {
  return (
    <div className={`gap-3 ${className}`}>
      <Link to="/login?mode=signup" className="btn-primary flex-1">
        Create account
      </Link>
      <Link to="/about" className="btn-glass">
        How it works
      </Link>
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
    <div className={`glass grid-cols-3 rounded-2xl text-center ${className}`}>
      {[
        ['Helps done', stats?.helps_done],
        ['Minutes given', stats?.minutes_helped],
        ['Members', stats?.members],
      ].map(([label, value], i) => (
        <div key={label as string} className={`px-2 py-3 ${i ? 'border-l border-ink-900/8' : ''}`}>
          <p className="font-mono text-[20px] font-medium tabular-nums text-ink-950">
            {value ?? '–'}
          </p>
          <p className="mt-0.5 text-xs text-ink-500">{label}</p>
        </div>
      ))}
    </div>
  )
}
