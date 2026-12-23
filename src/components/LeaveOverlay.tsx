// Leaving the app (sign out, delete account) with one calm animation:
//   1. the app blurs and the big animated logo comes to the middle, with "Logging out…" under it;
//   2. the work is done (at least 0.9 s, so it never flashes past);
//   3. the welcome page is opened underneath, the blur clears, and the logo glides up and shrinks
//      into the welcome page's own logo (measured on screen), which then takes over.
// If the work fails (for example the account can't be deleted yet), the overlay simply goes away
// and the error is returned to the screen that asked.
// Start it from anywhere with leaveApp(kind, work). Styles: leave.css.
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { useNavigate } from 'react-router'
import { LogoAssemble } from './LogoAssemble'
import { t } from '../lib/i18n'
import './leave.css'

type Kind = 'logout' | 'delete'
type Request = { kind: Kind; work: () => Promise<void>; done: (error?: unknown) => void }

const EVENT = 'hm-leave'
const LABEL: Record<Kind, string> = { logout: 'Logging out', delete: 'Deleting your account' }
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** Run `work` (e.g. sign out) behind the leaving animation. Rejects if `work` fails. */
export function leaveApp(kind: Kind, work: () => Promise<void>): Promise<void> {
  return new Promise((resolve, reject) => {
    const done = (error?: unknown) => (error ? reject(error) : resolve())
    window.dispatchEvent(new CustomEvent<Request>(EVENT, { detail: { kind, work, done } }))
  })
}

type Phase = 'cover' | 'reveal' | 'handoff'

export function LeaveOverlay() {
  const [run, setRun] = useState<{ kind: Kind; phase: Phase } | null>(null)
  const [fly, setFly] = useState<CSSProperties>({})
  const logoRef = useRef<HTMLDivElement>(null)
  const navigate = useNavigate()

  useEffect(() => {
    async function onLeave(e: Event) {
      const { kind, work, done } = (e as CustomEvent<Request>).detail
      setFly({})
      setRun({ kind, phase: 'cover' })
      document.documentElement.classList.add('hm-leaving') // hides the welcome logo until handoff
      try {
        await Promise.all([work(), wait(900)])
      } catch (error) {
        document.documentElement.classList.remove('hm-leaving')
        setRun(null)
        return done(error)
      }

      navigate('/welcome', { replace: true })
      // wait for the welcome page's logo to be on screen, then fly ours onto it
      let target: Element | null = null
      for (let i = 0; i < 40 && !target; i++) {
        await wait(50)
        target = document.querySelector('[data-hero-logo] .logo-mark')
      }
      const mine = logoRef.current?.querySelector('.logo-mark')
      if (target && mine && logoRef.current) {
        const a = mine.getBoundingClientRect()
        const b = target.getBoundingClientRect()
        const box = logoRef.current.getBoundingClientRect()
        setFly({
          transformOrigin: `${a.left + a.width / 2 - box.left}px ${a.top + a.height / 2 - box.top}px`,
          transform: `translate(${b.left + b.width / 2 - (a.left + a.width / 2)}px, ${
            b.top + b.height / 2 - (a.top + a.height / 2)
          }px) scale(${b.width / a.width})`,
        })
      }
      setRun({ kind, phase: 'reveal' })
      await wait(640)
      // the welcome logo starts its own animation from the beginning as ours fades away
      document.documentElement.classList.remove('hm-leaving')
      window.dispatchEvent(new Event('hm-welcome-logo-restart'))
      setRun({ kind, phase: 'handoff' })
      await wait(350)
      setRun(null)
      done()
    }
    window.addEventListener(EVENT, onLeave)
    return () => window.removeEventListener(EVENT, onLeave)
  }, [navigate])

  if (!run) return null
  return (
    <div className={`leave leave-${run.phase}`} role="status" aria-live="polite">
      <div className="leave-veil" />
      <div className="leave-center">
        <div ref={logoRef} className="leave-logo" style={fly}>
          <LogoAssemble size={112} />
        </div>
        <p className="leave-label">
          {t(LABEL[run.kind])}
          <span className="leave-dots" aria-hidden>
            <span>.</span>
            <span>.</span>
            <span>.</span>
          </span>
        </p>
      </div>
    </div>
  )
}
