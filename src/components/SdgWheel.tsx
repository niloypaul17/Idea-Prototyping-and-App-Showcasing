// The UN Sustainable Development Goals on the About page: a wheel that turns slowly, and the 17 official icons.
// The UN lets anyone show them for information (Guidelines for the use of the SDG logo, August 2019), with rules:
// every colour as it is, nothing faded, nothing on or inside the wheel, icons whole and square, in order and
// aligned left. The icons in public/sdg/ are the UN's own drawings, taken from that document.
// The wheel keeps turning with "reduce motion" on (owner's motion rule, DESIGN_GUIDE.md); hovering or focusing it
// pauses it. Geometry and colours: src/lib/sdg.ts.
import { SDG_GOALS, wheelSegments } from '../lib/sdg'
import { t } from '../lib/i18n'

const SEGMENTS = wheelSegments(SDG_GOALS.length, 57, 100)

export function SdgWheel() {
  return (
    <div className="sdg-wheel mx-auto aspect-square w-full max-w-[220px] lg:max-w-[280px]" tabIndex={0} role="img" aria-label={t('The colour wheel of the 17 Sustainable Development Goals')}>
      <svg viewBox="-108 -108 216 216" className="sdg-spin size-full" aria-hidden="true">
        <circle r="108" fill="#fff" />
        {SEGMENTS.map((s, i) => (
          <path key={s.d} d={s.d} fill={SDG_GOALS[i].color} stroke="#fff" strokeWidth={4} />
        ))}
      </svg>
    </div>
  )
}

export function SdgIcons() {
  return (
    <ul className="grid grid-cols-4 gap-2 sm:grid-cols-6 md:gap-3">
      {SDG_GOALS.map((g) => (
        <li key={g.n}>
          <img src={`/sdg/${g.n}.svg`} alt={t('Goal {n}: {name}', { n: g.n, name: t(g.name) })} width={100} height={100} loading="lazy" className="aspect-square w-full" />
        </li>
      ))}
    </ul>
  )
}
