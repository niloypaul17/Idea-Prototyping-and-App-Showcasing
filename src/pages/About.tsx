import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { ArrowLeft } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { Card } from '../components/ui'
import { Backdrop } from '../components/Backdrop'
import { SdgWheel } from '../components/SdgWheel'
import { Footer } from '../components/Footer'
import { t } from '../lib/i18n'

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

// About & Impact: the problem, how Haatmilao solves it, live impact numbers and the SDGs.
export default function About() {
  const navigate = useNavigate()
  const [impact, setImpact] = useState<Impact | null>(null)
  useEffect(() => {
    supabase.rpc('impact_stats').then(({ data }) => data && setImpact(data))
  }, [])

  const money = impact ? Math.round((impact.minutes_helped / 60) * TUTOR_BDT_PER_HOUR) : 0
  const co2 = impact ? (impact.on_the_way_helps * TRIP_KM_AVOIDED * CO2_KG_PER_KM).toFixed(1) : '0'

  return (
    <div className="mx-auto min-h-dvh w-full max-w-[480px] pb-12 md:max-w-[720px] md:pt-6">
      <Backdrop live={false} />
      <header className="flex items-center gap-2 px-2 pt-3">
        <button
          onClick={() => navigate(-1)}
          className="flex size-11 items-center justify-center rounded-[10px] text-ink-700 hover:bg-ink-100"
          aria-label={t('Back')}
        >
          <ArrowLeft size={20} strokeWidth={1.5} />
        </button>
      </header>
      <main className="rise-in space-y-8 px-4">
        <section>
          <h1 className="text-[26px] font-semibold leading-8 tracking-tight text-ink-950">
            {t('A community app, built on handshakes')}
          </h1>
          <p className="mt-2 text-[15px] leading-6 text-ink-700">
            {t('Haatmilao (হাত মেলাও, “shake hands”) brings the people of a campus, office or area together in one place: help each other, play and share games, plan tours, and find jobs, internships and rooms. Help is one part, and every help starts with a handshake.')}
          </p>
        </section>

        <section aria-label={t('Live impact')}>
          <p className="mb-2 text-[13px] font-medium text-ink-700">{t('Help so far, live')}</p>
          <div className="grid grid-cols-2 gap-2">
            {[
              ['Helps confirmed by QR', impact?.helps_done],
              ['Minutes of help', impact?.minutes_helped],
              ['Matched on the way', impact?.on_the_way_helps],
              ['Open right now', impact?.open_requests],
              ['Saved vs paid help', impact ? `৳${money.toLocaleString('en-US')}` : undefined],
              ['CO₂ avoided', impact ? `${co2} kg` : undefined],
            ].map(([k, v]) => (
              <Card key={k as string} className="px-4 py-3">
                <p className="text-[22px] font-medium tabular-nums text-ink-950">
                  {v ?? '–'}
                </p>
                <p className="mt-0.5 text-xs text-ink-500">{k}</p>
              </Card>
            ))}
          </div>
          <p className="mt-2 text-xs leading-5 text-ink-500">
            {t('Money saved assumes ৳')}{TUTOR_BDT_PER_HOUR}{t('/hour for paid help. CO₂ assumes each on-the-way help avoids a')} {TRIP_KM_AVOIDED} {t('km CNG trip at')} {CO2_KG_PER_KM} {t('kg/km.')}
          </p>
        </section>

        <section>
          <h2 className="text-[17px] font-semibold text-ink-950">{t('The problem')}</h2>
          <ul className="mt-2 space-y-2 text-[15px] leading-6 text-ink-700">
            <li>
              {t('People who live, study or work near each other still use scattered Facebook groups and chats for help, games, trips, jobs and rooms.')}
            </li>
            <li>{t('There is no matching by place or trust, and good posts get lost in the noise.')}</li>
            <li>{t('Paid help shuts out students who can\'t pay, and meeting strangers feels unsafe.')}</li>
          </ul>
        </section>

        <section>
          <h2 className="text-[17px] font-semibold text-ink-950">{t('What is inside')}</h2>
          <ul className="mt-2 space-y-2 text-[15px] leading-6 text-ink-700">
            <li><span className="font-medium text-ink-950">{t('Communities.')}</span> {t('Join your campus, office or area with a code. Posts are seen inside it.')}</li>
            <li><span className="font-medium text-ink-950">{t('Help.')}</span> {t('Ask, find requests on your way, spend spare minutes, send small things by relay.')}</li>
            <li><span className="font-medium text-ink-950">{t('Games.')}</span> {t('Play games made by members, upload your own after an admin checks it, and win the daily games.')}</li>
            <li><span className="font-medium text-ink-950">{t('Tours.')}</span> {t('Plan a trip with an end-to-end encrypted chat, plan, costs and map, and find a hotel or guest house on a 3D map (book on the hotel\'s own site or on booking sites).')}</li>
            <li><span className="font-medium text-ink-950">{t('Jobs and To-let.')}</span> {t('Jobs, internships, rooms and flats posted by members.')}</li>
          </ul>
        </section>

        <section>
          <h2 className="text-[17px] font-semibold text-ink-950">{t('How help works')}</h2>
          <ol className="mt-2 space-y-3 text-[15px] leading-6 text-ink-700">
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

        <section>
          <h2 className="text-[17px] font-semibold text-ink-950">{t('Sustainable Development Goals')}</h2>
          <div className="mt-4">
            <SdgWheel />
          </div>
          <ul className="mt-5 space-y-2">
            {SDGS.map(([n, name, how]) => (
              <li key={n} className="flex gap-3">
                <span className="w-8 shrink-0 text-[15px] font-medium tabular-nums text-accent-strong">
                  {n}
                </span>
                <span className="text-sm leading-5 text-ink-700">
                  <span className="font-medium text-ink-950">{name}.</span> {how}
                </span>
              </li>
            ))}
          </ul>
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
