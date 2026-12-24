import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { Info } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { Card, PageHeader } from '../components/ui'
import { Backdrop } from '../components/Backdrop'
import { SdgIcons, SdgWheel } from '../components/SdgWheel'
import { Footer } from '../components/Footer'
import { locale, num, t } from '../lib/i18n'

interface Impact {
  helps_done: number
  minutes_helped: number
  credits_moved: number
  on_the_way_helps: number
  open_requests: number
  members: number
  circles: number
}

// Assumptions behind the derived numbers, shown on the page so anyone can check them.
const TUTOR_BDT_PER_HOUR = 300 // typical peer-tutoring rate in Dhaka
const TRIP_KM_AVOIDED = 3 // a separate CNG trip someone did not have to make
const CO2_KG_PER_KM = 0.12 // CNG auto-rickshaw, per km

const SDGS = [
  ['3', 'Good health', 'Urgent blood requests shown first to people nearby'],
  [
    '4',
    'Quality education',
    'Peer study help, skill swaps, AI hints that teach instead of answering',
  ],
  ['5', 'Gender equality', 'Women-only rides and Route Twins, Safe Walk, arrival check-in'],
  ['8', 'Decent work', 'Jobs and internships posted by members, small tasks, Proof of Help for CVs'],
  ['10', 'Reduced inequalities', 'Shabash points instead of money, so anyone can get help'],
  ['11', 'Sustainable communities', 'Communities for campuses, offices and areas, local help, tours and rooms to let'],
  ['12', 'Responsible consumption', 'Share and borrow instead of buying'],
  ['13', 'Climate action', 'Help on trips people already make: fewer extra rides'],
]

const UN_SDG = 'https://www.un.org/sustainabledevelopment/'
const UN_RULES = 'https://www.un.org/sustainabledevelopment/wp-content/uploads/2019/01/SDG_Guidelines_AUG_2019_Final.pdf'

// About & Impact: the problem, how Haatmilao solves it, live impact numbers and the SDGs.
// Phones: one column. Computers: the numbers in one row, the three texts side by side, the goals beside their wheel.
export default function About() {
  const [impact, setImpact] = useState<Impact | null>(null)
  useEffect(() => {
    supabase.rpc('impact_stats').then(({ data }) => data && setImpact(data))
  }, [])

  const money = impact ? Math.round((impact.minutes_helped / 60) * TUTOR_BDT_PER_HOUR) : 0
  const co2 = impact ? (impact.on_the_way_helps * TRIP_KM_AVOIDED * CO2_KG_PER_KM).toFixed(1) : '0'

  return (
    <div className="mx-auto min-h-dvh w-full max-w-[480px] pb-12 md:max-w-[720px] md:pt-6 lg:max-w-[1400px]">
      <Backdrop live={false} />
      <PageHeader
        title={t('A community app, built on handshakes')}
        icon={Info}
        back
      />
      <main className="rise-in space-y-8 px-4 md:px-6">
        <section>
          <p className="max-w-[80ch] text-base leading-6 text-ink-700">
            {t('Haatmilao (হাত মেলাও, “shake hands”) brings the people of a campus, office or area together in one place: help each other, play and share games, plan tours, and find jobs, internships and rooms. Help is one part, and every help starts with a handshake.')}
          </p>
        </section>

        <section aria-label={t('Live impact')}>
          <p className="mb-2 text-sm font-medium text-ink-700">{t('Help so far, live')}</p>
          <div className="grid grid-cols-2 gap-2 md:grid-cols-3 lg:grid-cols-6 lg:gap-3">
            {[
              ['Helps confirmed by QR', impact?.helps_done],
              ['Minutes of help', impact?.minutes_helped],
              ['Matched on the way', impact?.on_the_way_helps],
              ['Open right now', impact?.open_requests],
              ['Saved vs paid help', impact ? `৳${money.toLocaleString(locale())}` : undefined],
              ['CO₂ avoided', impact ? `${co2} ${t('kg')}` : undefined],
            ].map(([k, v]) => (
              <Card key={k as string} className="px-4 py-3">
                <p className="text-[22px] font-medium tabular-nums text-ink-950">
                  {v === undefined ? '–' : num(v as string | number)}
                </p>
                <p className="mt-0.5 text-xs text-ink-500">{t(k as string)}</p>
              </Card>
            ))}
          </div>
          <p className="mt-2 text-xs leading-5 text-ink-500">
            {t('Money saved assumes ৳')}{num(TUTOR_BDT_PER_HOUR)}{t('/hour for paid help. CO₂ assumes each on-the-way help avoids a')} {num(TRIP_KM_AVOIDED)} {t('km CNG trip at')} {num(CO2_KG_PER_KM)} {t('kg/km.')}
          </p>
        </section>

        <div className="space-y-8 lg:grid lg:grid-cols-3 lg:gap-8 lg:space-y-0">
          <section>
            <h2 className="text-[17px] font-semibold text-ink-950">{t('The problem')}</h2>
            <ul className="mt-2 space-y-2 text-base leading-6 text-ink-700">
              <li>
                {t('People who live, study or work near each other still use scattered Facebook groups and chats for help, games, trips, jobs and rooms.')}
              </li>
              <li>{t('There is no matching by place or trust, and good posts get lost in the noise.')}</li>
              <li>{t('Paid help shuts out students who can\'t pay, and meeting strangers feels unsafe.')}</li>
            </ul>
          </section>

          <section>
            <h2 className="text-[17px] font-semibold text-ink-950">{t('What is inside')}</h2>
            <ul className="mt-2 space-y-2 text-base leading-6 text-ink-700">
              <li><span className="font-medium text-ink-950">{t('Communities.')}</span> {t('Join your campus, office or area with a code. Posts are seen inside it.')}</li>
              <li><span className="font-medium text-ink-950">{t('Help.')}</span> {t('Ask, find requests on your way, spend spare minutes, send small things by relay.')}</li>
              <li><span className="font-medium text-ink-950">{t('Games.')}</span> {t('Play games made by members, upload your own after an admin checks it, and win the daily games.')}</li>
              <li><span className="font-medium text-ink-950">{t('Tours.')}</span> {t('Plan a trip with an end-to-end encrypted chat, plan, costs and map, and find a hotel or guest house on a 3D map (book on the hotel\'s own site or on booking sites).')}</li>
              <li><span className="font-medium text-ink-950">{t('Jobs and To-let.')}</span> {t('Jobs, internships, rooms and flats posted by members.')}</li>
            </ul>
          </section>

          <section>
            <h2 className="text-[17px] font-semibold text-ink-950">{t('How help works')}</h2>
            <ol className="mt-2 space-y-3 text-base leading-6 text-ink-700">
              <li>
                <span className="font-medium text-ink-950">{t('AI request writer.')}</span> {t('Type or speak in Bangla, English or Banglish. Gemini (with Groq as a fallback) returns the category, skills, urgency, a Shabash points estimate and a safety check.')}
              </li>
              <li>
                <span className="font-medium text-ink-950">{t('On-the-way matching.')}</span> {t('The database checks whose route passes within 600 m of the request and ranks them by arrival time, detour, skills, rating and verification, with a plain reason for each match.')}
              </li>
              <li>
                <span className="font-medium text-ink-950">{t('Privacy by default.')}</span> {t('Requests show only a ~200 m area; the exact spot is shared only with the matched partner. Routes are never shown to others.')}
              </li>
              <li>
                <span className="font-medium text-ink-950">{t('QR handshake.')}</span> {t('The helper shows a one-time code, the requester scans it. It only works face to face, so help can\'t be faked.')}
              </li>
              <li>
                <span className="font-medium text-ink-950">{t('Shabash points.')}</span> {t('Helping earns Shabash points, and the person you helped can send you a thank-you card. Nothing is spent, so you can ask any time. Trust levels unlock the sensitive things, like carrying items.')}
              </li>
            </ol>
          </section>
        </div>

        <section>
          <h2 className="text-[17px] font-semibold text-ink-950">{t('Sustainable Development Goals')}</h2>
          <div className="mt-4 space-y-5 lg:grid lg:grid-cols-[300px_minmax(0,1fr)] lg:items-center lg:gap-10 lg:space-y-0">
            <div>
              <SdgWheel />
              <p className="mt-3 text-center text-base font-medium leading-6 text-ink-950">{t('Haatmilao supports the Sustainable Development Goals')}</p>
            </div>
            <SdgIcons />
          </div>
          <h3 className="mt-6 text-[15px] font-semibold text-ink-950">{t('The goals our work helps')}</h3>
          <ul className="mt-2 space-y-2 lg:grid lg:grid-cols-2 lg:gap-x-10 lg:gap-y-2 lg:space-y-0">
            {SDGS.map(([n, name, how]) => (
              <li key={n} className="flex gap-3">
                <span className="w-8 shrink-0 text-[15px] font-medium tabular-nums text-accent-strong">
                  {num(n)}
                </span>
                <span className="text-sm leading-5 text-ink-700">
                  <span className="font-medium text-ink-950">{t(name as string)}:</span> {t(how as string)}
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-4 max-w-[90ch] text-xs leading-5 text-ink-500">
            {t('The wheel and the icons belong to the United Nations. The content of this page has not been approved by the United Nations and does not reflect the views of the United Nations or its officials or Member States.')}
          </p>
          <p className="mt-1 flex flex-wrap gap-x-5 text-[13px]">
            <a href={UN_SDG} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center font-medium text-accent-strong hover:underline">{t('UN page about the goals')}</a>
            <a href={UN_RULES} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center font-medium text-accent-strong hover:underline">{t('UN rules for using the icons')}</a>
          </p>
        </section>

        <p className="text-xs leading-5 text-ink-500">
          {t('Built in Bangladesh with free, open tools: React, Supabase, Gemini, OpenStreetMap. Map data © OpenStreetMap contributors.')}{' '}
          <Link to="/terms" className="font-medium text-accent-strong hover:underline">
            {t('Terms')}
          </Link>{' '}
          {t('and')}{' '}
          <Link to="/privacy" className="font-medium text-accent-strong hover:underline">
            {t('Privacy')}
          </Link>
        </p>
      </main>
      <Footer />
    </div>
  )
}
