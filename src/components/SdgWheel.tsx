// A wheel of the 17 Sustainable Development Goals that turns slowly (About page).
// The goals Haatmilao works on are in full colour, the others faded; the logo sits in the middle.
// It keeps turning with "reduce motion" on (owner's motion rule, DESIGN_GUIDE.md); hovering or
// focusing it pauses it. Geometry and colours: src/lib/sdg.ts.
import { LogoMark } from './Logo'
import { SDG_GOALS, SERVED, wheelSegments } from '../lib/sdg'
import { num, t } from '../lib/i18n'

const R0 = 46 // inner radius of the coloured ring
const R1 = 100 // outer radius
const SEGMENTS = wheelSegments(SDG_GOALS.length, R0, R1)

export function SdgWheel() {
  const served = SDG_GOALS.filter((g) => SERVED.has(g.n))
  return (
    <figure className="flex flex-col items-center">
      <div
        className="sdg-wheel relative aspect-square w-full max-w-[260px]"
        tabIndex={0}
        role="img"
        aria-label={t('The 17 Sustainable Development Goals. Haatmilao works on goals {v1}.', { v1: served
          .map((g) => `${num(g.n)} ${t(g.name)}`)
          .join(', ') })}
      >
        <svg viewBox="-104 -104 208 208" className="sdg-spin size-full" aria-hidden="true">
          {SEGMENTS.map((s, i) => {
            const g = SDG_GOALS[i]
            const on = SERVED.has(g.n)
            return (
              <g key={g.n} opacity={on ? 1 : 0.28}>
                <path d={s.d} fill={g.color} stroke="var(--color-paper)" strokeWidth={1.5} />
                <text
                  x={s.label.x}
                  y={s.label.y}
                  transform={`rotate(${s.angle} ${s.label.x} ${s.label.y})`}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill="#fff"
                  fontSize={on ? 15 : 12}
                  fontWeight={600}
                >
                  {num(g.n)}
                </text>
              </g>
            )
          })}
        </svg>
        {/* the logo stays upright in the middle while the ring turns */}
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="glass flex size-[34%] items-center justify-center rounded-full">
            <LogoMark size={44} />
          </div>
        </div>
      </div>
      <figcaption className="mt-3 text-center text-sm leading-5 text-ink-500">
        {t('In colour: the goals Haatmilao works on')}
      </figcaption>
    </figure>
  )
}
