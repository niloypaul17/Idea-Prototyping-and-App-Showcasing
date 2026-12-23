import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { ExternalLink, Ticket } from 'lucide-react'
import '../lib/plainGlass'
import { GlassTabs } from '@/components/liquid-glass/glass-tabs'
import { DateBoxes } from '../components/DateBoxes'
import { Card, Field, PageHeader, inputClass } from '../components/ui'
import { TICKET_CITIES, nearestCity, ticketLinks, type TicketLink } from '../lib/tickets'
import { t } from '../lib/i18n'

// today in this phone's time zone, as YYYY-MM-DD
const today = () => new Date().toLocaleDateString('en-CA')

export default function Tickets() {
  const [params] = useSearchParams()
  const tour = params.get('tour')
  const [start] = useState(today)
  const [kind, setKind] = useState<'one' | 'round'>(params.get('to') ? 'round' : 'one')
  const [from, setFrom] = useState('Dhaka')
  const [to, setTo] = useState(() => {
    const lat = Number(params.get('lat'))
    const lng = Number(params.get('lng'))
    return (params.get('lat') && nearestCity({ lat, lng })?.name) || ''
  })
  const given = (key: string) => ((params.get(key) ?? '') >= start ? params.get(key)! : '')
  const [go, setGo] = useState(() => given('from'))
  const [back, setBack] = useState(() => given('to'))

  const a = TICKET_CITIES.find((c) => c.name === from)
  const b = TICKET_CITIES.find((c) => c.name === to)
  const ready = a && b && a !== b && go && (kind === 'one' || (back && back >= go))
  const links = ready ? ticketLinks(a, b, go, kind === 'round' ? back : '') : null

  const city = (label: string, value: string, set: (v: string) => void) => (
    <Field label={t(label)}>
      <select value={value} onChange={(e) => set(e.target.value)} className={inputClass}>
        <option value="">{t('Choose a city')}</option>
        {TICKET_CITIES.map((c) => (
          <option key={c.name}>{c.name}</option>
        ))}
      </select>
    </Field>
  )

  return (
    <div className="page pb-8">
      <PageHeader title={t('Book tickets')} subtitle={t('Train, bus or flight, on the seller\'s own site')} icon={Ticket} />
      <div className="pc-cols px-4 md:px-6">
        <Card className="space-y-4 p-4">
          <GlassTabs
            aria-label={t('Trip')}
            value={kind}
            onValueChange={setKind}
            options={[
              { value: 'one', label: t('One way') },
              { value: 'round', label: t('Round trip') },
            ]}
            className="!grid w-full grid-cols-2 !rounded-[14px]"
            highlightClassName="!rounded-[10px] bg-white dark:bg-white/15"
          />
          {city('From', from, setFrom)}
          {city('To', to, setTo)}
          <div>
            <span className="mb-1.5 block text-sm font-medium text-ink-700">{t('Going on')}</span>
            <DateBoxes label={t('Going on')} min={start} value={go} onChange={setGo} />
          </div>
          {kind === 'round' && (
            <div>
              <span className="mb-1.5 block text-sm font-medium text-ink-700">{t('Coming back on')}</span>
              <DateBoxes label={t('Coming back on')} min={go || start} value={back} onChange={setBack} />
            </div>
          )}
        </Card>

        <Card className="mt-3 space-y-4 p-4">
          {!links ? (
            <p className="text-sm text-ink-700">
              {a && a === b ? t('Choose two different cities.') : t('Choose the cities and dates to see where to buy.')}
            </p>
          ) : (
            <>
              <Sellers title={t('Train')} links={links.train} none="No train between these two cities."
                note={t('The railway site asks you to sign in first, and you may need to choose the trip there yourself. Seats open about 10 days before the journey (7 days from 1 January 2027).')} />
              <Sellers title={t('Bus')} links={links.bus}
                note={t('Shohoz opens with your cities and dates filled in. bdtickets fills in only the date: choose your cities there.')} />
              <Sellers title={t('Flight')} links={links.flight} none="No domestic airport for one of these cities."
                note={t('Both open with your cities and dates filled in, for one traveller.')} />
              <p className="text-xs leading-5 text-ink-700">
                {t('The seller shows the fare and takes the payment. Haatmilao sells nothing and takes no money.')}
              </p>
            </>
          )}
          <div className="border-t border-ink-100 pt-3 text-sm text-ink-900">
            {tour ? (
              <p>
                {t('Bought it?')} <Link className="font-medium underline" to={`/events/${tour}`}>{t('Open the event chat')}</Link> {t('and tap “Send a ticket”.')}
              </p>
            ) : (
              <p>
                {t('Going with friends?')} <Link className="font-medium underline" to="/events">{t('Make an event')}</Link> {t('and keep the tickets in its chat.')}
              </p>
            )}
            <p className="mt-1.5">
              {t('Travelling anyway?')} <Link className="font-medium underline" to="/route">{t('Add your route')}</Link> {t('so you can help someone on the way.')}
            </p>
          </div>
        </Card>
      </div>
    </div>
  )
}

function Sellers({ title, links, note, none }: { title: string; links: TicketLink[]; note: string; none?: string }) {
  return (
    <section aria-label={title}>
      <h2 className="text-sm font-semibold text-ink-950">{t(title)}</h2>
      {links.length === 0 ? (
        <p className="mt-1 text-sm text-ink-700">{none}</p>
      ) : (
        <>
          <p className="mt-1 text-xs leading-5 text-ink-700">{t(note)}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {links.map((l) => (
              <a key={l.label} href={l.url} target="_blank" rel="noopener noreferrer" className="btn-glass h-11 px-4 text-sm">
                {t(l.label)}
                <ExternalLink size={15} strokeWidth={1.75} aria-hidden />
              </a>
            ))}
          </div>
        </>
      )}
    </section>
  )
}
