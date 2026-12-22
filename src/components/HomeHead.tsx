// The top of Home: the welcome page's waves with a greeting, and every part of the app as a marigold badge on the wave.
// The badges only bob a little, so they are easy to press.
import { Link } from 'react-router'
import { openAssistant } from './Assistant'
import { PARTS } from './navItems'
import { PetalBadge } from './PetalBadge'
import { t } from '../lib/i18n'
import './home.css'

// one wave for the drawing and for the badges on it: up and down in px, x from 0 (left) to 1 (right)
const lift = (x: number) => Math.sin(x * 7.2 - 0.5) * 9
const LINE = Array.from({ length: 41 }, (_, i) => {
  const x = i / 40
  return `${i ? 'L' : 'M'}${(x * 1000).toFixed(0)} ${(60 + lift(x)).toFixed(1)}`
}).join('')

export function HomeHead({ hello, name }: { hello: string; name: string }) {
  return (
    <header className="home-head">
      <p className="text-[15px] leading-5">{hello}</p>
      <h1 className="truncate text-[28px] leading-9 font-semibold tracking-tight md:text-[38px] md:leading-[48px]">{name}</h1>
      <nav aria-label={t('Parts of Haatmilao')} className="home-parts">
        <svg className="home-waves" viewBox="0 0 1000 120" preserveAspectRatio="none" aria-hidden>
          {['one', 'two', 'three', 'thread'].map((c) => (
            <path key={c} className={`home-wave-${c}`} d={LINE} />
          ))}
        </svg>
        {PARTS.map((p, i) => {
          const props = {
            className: `home-part ${p.sec}`,
            style: { translate: `0 ${lift((i + 0.5) / PARTS.length).toFixed(1)}px`, ['--i' as string]: i },
          }
          const inner = (
            <>
              <PetalBadge icon={p.icon} />
              <span>{t(p.label)}</span>
            </>
          )
          return p.to === '#ai' ? (
            <button key={p.to} type="button" onClick={openAssistant} {...props}>
              {inner}
            </button>
          ) : (
            <Link key={p.to} to={p.to} {...props}>
              {inner}
            </Link>
          )
        })}
      </nav>
    </header>
  )
}
