import { useCallback, useEffect, useLayoutEffect, useState, type MouseEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { morphTo } from '../lib/morph'
import { Backdrop } from '../components/Backdrop'
import { LogoAssemble } from '../components/LogoAssemble'
import { ARRIVE_HOLD_MS, FeatureRing } from '../components/FeatureRing'
import { Footer } from '../components/Footer'
import { TestingNotice } from '../components/TestingNotice'
import { usePhone } from '../hooks/usePhone'
import { PhoneWelcome } from './PhoneWelcome'

// First screen for visitors. Phones get their own page (PhoneWelcome.tsx); the rest of this file is for wider screens.
// Sign in / Sign up sit at the top so they are one tap away.
// Below: the logo builds itself, the headline, a turning ring of cards (one per part of the community), and three steps,
// over a moving background that reacts to tilt. Laptop: text on the left, the ring on the right.
// Sign in / Sign up: the text fades and lifts away, the logo flies from the top into the
// middle of the ring, and the ring spins up while its cards fold into icon tiles (FeatureRing `leaving`);
// then the page changes and logo and tiles glide onto the sign-in ring (view transition,
// src/lib/morph.ts). Back from sign in is the same, backwards: the icons glide onto the folded tiles
// and the logo onto the ring's middle, then the tiles open into cards, the logo flies home to the top and
// the text comes back. Plays even with "reduce motion" on (owner's choice, welcome.css).
const FLY_MS = 700 // = FeatureRing's FOLD_MS, so the logo lands as the cards finish folding
const FLY_EASE = 'cubic-bezier(0.65, 0, 0.35, 1)'

// how far the top logo must move to sit in the middle of the card ring
function logoToRing() {
  const mark = document.querySelector<HTMLElement>('[data-hero-logo] .logo-mark')
  const ring = document.querySelector<HTMLElement>('.ring-stage')
  if (!mark || !ring) return null
  const a = mark.getBoundingClientRect()
  const b = ring.getBoundingClientRect()
  const dx = b.left + b.width / 2 - (a.left + a.width / 2)
  const dy = b.top + b.height / 2 - (a.top + a.height / 2)
  return { mark, transform: `translate(${dx}px, ${dy}px) scale(1.3)` }
}
export default function Landing() {
  return usePhone() ? <PhoneWelcome steps={<Steps className="grid" />} /> : <WideWelcome />
}

function WideWelcome() {
  // after signing out, the logo flies onto this page's logo, which then restarts its animation
  const [logoRun, setLogoRun] = useState(0)
  useEffect(() => {
    const restart = () => setLogoRun((n) => n + 1)
    window.addEventListener('hm-welcome-logo-restart', restart)
    return () => window.removeEventListener('hm-welcome-logo-restart', restart)
  }, [])

  const navigate = useNavigate()
  const { state, pathname } = useLocation()
  // back from the sign-in page (with the ring's angle there)
  const [back] = useState(() => {
    const st = state as { fromAuth?: boolean; orbitAngle?: number } | null
    return st?.fromAuth ? { angle: st.orbitAngle ?? 0 } : null
  })
  const [arriving, setArriving] = useState(Boolean(back))
  const [logoStill, setLogoStill] = useState(Boolean(back)) // the logo rests until it has landed
  // coming back: the logo starts in the ring's middle (before the first paint, so the view transition
  // lands it there), waits for the glide, then flies home while the cards open and the text returns
  useLayoutEffect(() => {
    if (!back) return
    const fly = logoToRing()
    if (fly) {
      fly.mark.style.transition = 'none'
      fly.mark.style.transform = fly.transform
    }
    const home = window.setTimeout(() => {
      if (fly) {
        fly.mark.style.transition = `transform ${FLY_MS}ms ${FLY_EASE}`
        fly.mark.style.transform = ''
      }
      setArriving(false)
    }, ARRIVE_HOLD_MS)
    // forget the "came back" note, so a reload just shows the page
    // landed: its loop carries on from the finished logo (welcome.css .welcome-back), and the
    // "came back" note is forgotten, so a reload just shows the page
    const done = window.setTimeout(() => {
      setLogoStill(false)
      navigate(pathname, { replace: true })
    }, ARRIVE_HOLD_MS + FLY_MS + 50)
    return () => {
      window.clearTimeout(home)
      window.clearTimeout(done)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, on arrival
  }, [])
  const [leaving, setLeaving] = useState<string | null>(null) // where we are going
  // a normal click on Sign in / Sign up (ctrl/cmd-click still opens a new tab)
  const go = (e: MouseEvent, to: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return
    e.preventDefault()
    setLeaving((cur) => cur ?? to)
  }
  // leaving: fly the top logo into the middle of the card ring (where the sign-in page's logo sits)
  useEffect(() => {
    if (!leaving) return
    const fly = logoToRing()
    if (!fly) return
    fly.mark.style.transition = `transform ${FLY_MS}ms ${FLY_EASE}`
    fly.mark.style.transform = fly.transform
  }, [leaving])
  // the cards have folded into icons: change page; the sign-in ring starts at the same angle
  const onLeft = useCallback(
    (angle: number) => {
      if (leaving) morphTo(navigate, leaving, { fromWelcome: true, orbitAngle: angle })
    },
    [leaving, navigate],
  )

  return (
    <div
      className={`relative min-h-dvh overflow-x-clip ${leaving ? 'welcome-leaving' : ''} ${back ? 'welcome-back' : ''} ${arriving ? 'welcome-arriving' : ''} ${logoStill ? 'welcome-logo-still' : ''}`}
    >
      <Backdrop />
      <WelcomeBody
        logoRun={logoRun}
        go={go}
        leaving={Boolean(leaving)}
        onLeft={onLeft}
        arriveAngle={back?.angle}
      />
    </div>
  )
}

// The page itself. `leave-fade` parts fade away while leaving for Sign in / Sign up (welcome.css).
function WelcomeBody({
  logoRun,
  go,
  leaving = false,
  onLeft,
  arriveAngle,
}: {
  logoRun: number
  go?: (e: MouseEvent, to: string) => void
  leaving?: boolean
  onLeft?: (angle: number) => void
  arriveAngle?: number
}) {
  return (
    <>
      <div className="mx-auto w-full max-w-[480px] md:max-w-[640px] lg:max-w-[1120px]">
        <header className="leave-fade flex items-center justify-between gap-2 px-4 pt-4 lg:px-8 lg:pt-6">
          <Link
            to="/about"
            className="rounded-md px-2 py-2 text-[14px] font-medium text-ink-700 hover:text-ink-950"
          >
            How it works
          </Link>
          <nav className="flex gap-2" aria-label="Account">
            <Link
              to="/login"
              onClick={(e) => go?.(e, '/login')}
              className="btn-glass h-10 rounded-[10px] px-4 text-[14px]"
            >
              Sign in
            </Link>
            <Link
              to="/login?mode=signup"
              onClick={(e) => go?.(e, '/login?mode=signup')}
              className="btn-primary h-10 rounded-[10px] px-4 text-[14px]"
            >
              Sign up
            </Link>
          </nav>
        </header>

        <div className="lg:grid lg:min-h-[calc(100dvh-88px)] lg:grid-cols-[minmax(0,1fr)_540px] lg:items-center lg:gap-10 lg:px-4 lg:pb-12">
          <section className="px-4 pt-4 text-center lg:pt-0 lg:text-left">
            {/* data-hero-logo: where the logo lands after signing out (LeaveOverlay); its logo square
                also morphs into the sign-in page's logo (auth.css) */}
            <div data-hero-logo="">
              <LogoAssemble key={logoRun} size={56} className="lg:items-start" />
            </div>
            <p className="leave-fade rise-in mt-4 text-[13px] font-medium text-accent-strong [animation-delay:260ms] lg:mt-6">
              হাত মেলাও · a community app
            </p>
            <h1 className="leave-fade rise-in mt-1 text-[28px] font-semibold leading-[34px] tracking-tight text-ink-950 [animation-delay:300ms] lg:mt-6 lg:text-[50px] lg:leading-[54px]">
              Your community, in one app
            </h1>
            <p className="leave-fade rise-in mx-auto mt-2 max-w-[340px] text-[15px] leading-[22px] text-ink-700 [animation-delay:380ms] lg:mx-0 lg:mt-4 lg:max-w-[480px] lg:text-[18px] lg:leading-7">
              Help each other, play and share games, plan tours, find jobs and rooms. Say thanks
              with Shabash points, never money.
            </p>
            {/* the kinds of community, so it is clear who the app is for */}
            <ul className="leave-fade rise-in mt-4 flex flex-wrap justify-center gap-1.5 [animation-delay:440ms] lg:justify-start" aria-label="Kinds of community">
              {['Campus', 'Office', 'Neighbourhood', 'Tour group'].map((c) => (
                <li key={c} className="glass rounded-md px-2.5 py-1 text-[12px] font-medium text-ink-700">
                  {c}
                </li>
              ))}
            </ul>
            {/* laptop: the three steps under the headline */}
            <Steps className="leave-fade hidden lg:mt-10 lg:grid lg:max-w-[520px]" />
          </section>

          <section className="mt-4 lg:mt-0" aria-label="Features">
            <FeatureRing
              tiles
              leaving={leaving}
              onLeft={onLeft}
              arriveAngle={arriveAngle}
            />
          </section>
        </div>

        {/* phones and tablets: the three steps after the ring */}
        <div className="leave-fade px-4 pb-6 pt-5 lg:hidden">
          <Steps className="grid" />
        </div>
        <Footer className={leaving ? 'is-leaving' : ''} />
        <TestingNotice page="welcome" />
      </div>
    </>
  )
}

// How it works in three short steps (replaces the live numbers, which stay on the About page).
function Steps({ className }: { className: string }) {
  const steps = [
    ['Join', 'Your campus, office or area'],
    ['Take part', 'Help, play, plan, post'],
    ['Say thanks', 'Shabash points, never money'],
  ]
  return (
    <ol className={`glass grid-cols-3 rounded-2xl text-left ${className}`}>
      {steps.map(([title, text], i) => (
        <li key={title} className={`px-3 py-3 ${i ? 'border-l border-ink-900/8' : ''}`}>
          <span className="tabular-nums text-[12px] text-ink-500">0{i + 1}</span>
          <p className="mt-0.5 text-[14px] font-semibold text-ink-950">{title}</p>
          <p className="mt-0.5 text-[12px] leading-4 text-ink-500">{text}</p>
        </li>
      ))}
    </ol>
  )
}
