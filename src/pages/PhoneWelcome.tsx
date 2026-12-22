// The welcome page on phones (laptops keep Landing's own layout).
// Opening, once per app start: two cords travel in from opposite corners and bend into the logo's two brackets, the shared
// square lands between them, and "Haat" and "milao" slide in from the two sides and meet. Then the logo flies to its place
// at the top while the ribbons cross and the page rises (RibbonScene). A tap skips the opening.
// Sign in / Sign up: the text fades and the ribbons flow on into the sign-in page (Auth.tsx).
import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { FeatureRing } from '../components/FeatureRing'
import { Footer } from '../components/Footer'
import { LOGO_PATHS, LOGO_VIEWBOX } from '../components/Logo'
import { RibbonScene } from '../components/RibbonScene'
import { TestingNotice } from '../components/TestingNotice'
import '../components/phone-welcome.css'

const OPENING_MS = 2300
const LEAVE_MS = 200
// one bracket of the logo as a line, carried on past the edge of the screen; the other bracket is the same line turned round
const CORD = 'M156 48H68A24 24 0 0 0 44 72V160C44 420 -160 470 -760 620'

let opened = false // the opening has played since the app was started

export function PhoneWelcome({ steps }: { steps: ReactNode }) {
  const navigate = useNavigate()
  const { state } = useLocation()
  const sheet = useRef<HTMLElement>(null)
  const mark = useRef<SVGSVGElement>(null)
  // no opening when coming back from sign in, or after signing out (LeaveOverlay flies its own logo here)
  const [opening, setOpening] = useState(
    () => !opened && !(state as { fromAuth?: boolean } | null)?.fromAuth && !document.documentElement.classList.contains('hm-leaving'),
  )
  const [played] = useState(opening)
  const [leaving, setLeaving] = useState(false)

  useEffect(() => {
    if (!opening) return
    const t = window.setTimeout(() => setOpening(false), OPENING_MS)
    return () => window.clearTimeout(t)
  }, [opening])

  // the opening is over: the logo at the top starts where the big one was, and flies home
  useEffect(() => {
    if (opening) return
    opened = true
    const el = mark.current
    if (!played || !el) return
    const r = el.getBoundingClientRect()
    const dx = innerWidth / 2 - (r.left + r.width / 2)
    const dy = innerHeight * 0.44 - (r.top + r.height / 2)
    el.animate([{ transform: `translate(${dx}px, ${dy}px) scale(${104 / r.width})` }, { transform: 'none' }], {
      duration: 800,
      easing: 'cubic-bezier(0.5, 0, 0.15, 1)',
    })
  }, [opening, played])

  const go = (e: MouseEvent, to: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return
    e.preventDefault()
    if (leaving) return
    setLeaving(true)
    window.setTimeout(() => navigate(to, { state: { fromWelcome: true } }), LEAVE_MS)
  }

  return (
    <div className={`pw flow-root ${opening ? 'pw-opening' : ''} ${played ? 'pw-played' : ''} ${leaving ? 'pw-leaving' : ''}`}>
      <RibbonScene pose={opening ? 'away' : 'welcome'} sheet={sheet} />

      <header className="pw-top">
        <div data-hero-logo="" className="flex items-center gap-2.5">
          <span className="logo-mark block size-8">
            <svg ref={mark} className="pw-mark" width={32} height={32} viewBox={LOGO_VIEWBOX} fill="currentColor" aria-hidden>
              {LOGO_PATHS.map((d) => (
                <path key={d} d={d} />
              ))}
            </svg>
          </span>
          <span className="pw-in text-[19px] font-semibold tracking-tight">Haatmilao</span>
        </div>
        <Link to="/about" className="pw-in -mr-2 flex h-11 items-center px-2 text-[14px] font-medium">
          How it works
        </Link>
      </header>

      <main ref={sheet} className="pw-sheet">
        <h1 className="text-[27px] font-semibold leading-[32px] tracking-tight text-ink-950">Your community, in one app</h1>
        <p className="mt-2 text-[15px] leading-[22px] text-ink-700">
          Help each other, play and share games, plan tours, find jobs and rooms. Say thanks with Shabash points, never money.
        </p>
        <nav className="mt-5 grid grid-cols-2 gap-2.5" aria-label="Account">
          <Link to="/login?mode=signup" onClick={(e) => go(e, '/login?mode=signup')} className="btn-primary h-[52px] rounded-[12px] text-[16px]">
            Sign up
          </Link>
          <Link to="/login" onClick={(e) => go(e, '/login')} className="btn-glass h-[52px] rounded-[12px] text-[16px]">
            Sign in
          </Link>
        </nav>
        <p className="mt-4 text-[13px] leading-5 text-ink-700">For a campus, an office, a neighbourhood or a tour group.</p>
        <section className="-mx-5 mt-5" aria-label="Features">
          <FeatureRing />
        </section>
        <div className="pb-6 pt-5">{steps}</div>
      </main>

      {opening ? (
        <div className="pw-opening-stage" onPointerDown={() => setOpening(false)} aria-hidden>
          <svg className="pw-cords" width={104} height={104} viewBox={LOGO_VIEWBOX} fill="none" strokeWidth={32} strokeLinecap="round">
            <path className="pw-cord" d={CORD} stroke="#c4e4d8" />
            <path className="pw-cord" d={CORD} stroke="#f2b53a" transform="rotate(180 128 128)" />
            <path className="pw-square" d={LOGO_PATHS[2]} fill="#ffffff" />
          </svg>
          <p className="pw-name">
            <span>Haat</span>
            <span>milao</span>
          </p>
          <p className="pw-bangla" lang="bn">
            হাত মেলাও
          </p>
        </div>
      ) : (
        <>
          <Footer className={leaving ? 'is-leaving' : ''} />
          <TestingNotice page="welcome" delay={played ? 2600 : 900} />
        </>
      )}
    </div>
  )
}
