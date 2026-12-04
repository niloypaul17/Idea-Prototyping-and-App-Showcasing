// Terms and privacy, in plain words (/terms, public). Written to set honest expectations for a student
// prototype in testing: no warranty, credits are not money, safety first, what is stored, who sees it,
// and the free open-source parts it is built on. Not legal advice; a lawyer should check it before
// Haatmilao ever opens to the public.
import type { ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { ArrowLeft } from 'lucide-react'
import { Backdrop } from '../components/Backdrop'

const UPDATED = '4 December 2026'

export default function Terms() {
  const navigate = useNavigate()
  return (
    <div className="mx-auto min-h-dvh w-full max-w-[480px] pb-12 md:max-w-[720px] md:pt-6">
      <Backdrop live={false} />
      <header className="flex items-center gap-2 px-2 pt-3">
        <button
          onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/welcome'))}
          className="flex size-11 items-center justify-center rounded-[10px] text-ink-700 hover:bg-ink-100"
          aria-label="Back"
        >
          <ArrowLeft size={20} strokeWidth={1.5} />
        </button>
      </header>
      <div className="rise-in space-y-7 px-4">
        <section>
          <h1 className="text-[26px] font-semibold leading-8 tracking-tight text-ink-950">Terms and privacy</h1>
          <p className="mt-1 text-sm text-ink-500">Last updated {UPDATED}</p>
          <p className="mt-3 text-[15px] leading-6 text-ink-700">
            Haatmilao is a student prototype made by Arnob Sarker Supta and Niloy Paul for the JARVIS 5.0
            and ICRPSET 2026 competitions. It is in testing: it is not a company, not a public service,
            and registration is closed. By using it you agree to what is written here.
          </p>
        </section>

        <Part title="Testing, no promises">
          <li>The app is provided as it is, for testing and demonstration. It may change, stop working or lose data at any time.</li>
          <li>We give no guarantee that it is correct, available or fit for any purpose, and we are not responsible for any loss that comes from using it, as far as the law allows.</li>
          <li>The people, requests, listings and numbers you see are demo data made up for the test.</li>
          <li>Meant for adults (18 or older).</li>
        </Part>

        <Part title="Time credits are not money">
          <li>Credits only count minutes of help between members. They have no money value and can't be bought, sold, exchanged or cashed out.</li>
          <li>Nothing in Haatmilao is a payment service. Never pay anyone because of something you saw here.</li>
        </Part>

        <Part title="Be safe">
          <li>Help happens between people, not by us. You decide whom you meet and what you do; meet in public places.</li>
          <li>In an emergency call 999. For blood requests, confirm with the hospital before going.</li>
          <li>Not allowed: cash, weapons, drugs, other people's documents, harassment, scams, or anything illegal. Report it with the flag button; admins can hide it or ban the account.</li>
          <li>The AI assistant can be wrong. Check anything important yourself.</li>
        </Part>

        <Part title="What we store">
          <li>Your account: email, name, and the profile you fill in (bio, skills).</li>
          <li>What you post and do: requests, chats and photos you send, ratings, trips you save, tours, applications and CVs you upload.</li>
          <li>Location only when you share it: others see an area of about 200 m; the exact spot goes only to the person you are matched with.</li>
          <li>What you type to the AI assistant, to keep it safe and to measure it for the competition.</li>
          <li>No ads, no tracking, no selling or sharing of your data with anyone.</li>
        </Part>

        <Part title="Who sees what">
          <li>Your credit balance, email, chats, trips, exact location and CVs are private to you (and the person in that chat or help).</li>
          <li>Admins see only what someone reported (the reported words) and public profiles, never your chats or private details. People who report stay anonymous.</li>
          <li>To answer, the AI assistant sends your message (and voice, if you use it) to Google Gemini, or to Groq as a backup; it is not used to show you ads.</li>
        </Part>

        <Part title="Where it runs">
          <li>The app is hosted on Vercel; accounts and data are kept in Supabase. Both are run on their free plans.</li>
          <li>You can delete your account and its data at any time in Settings, Delete my account.</li>
        </Part>

        <Part title="Built with free, open-source parts">
          <li>React, React Router, Supabase JS (MIT), Leaflet (BSD), React Leaflet (Hippocratic License 2.1), lucide icons (ISC), jsQR (Apache 2.0), qrcode and browser-image-compression (MIT).</li>
          <li>Fonts: Inter Tight and JetBrains Mono (SIL Open Font License).</li>
          <li>Map data © OpenStreetMap contributors (ODbL). The Haatmilao name, logo and icons are our own.</li>
          <li>“AIUB Campus” is a demo circle for students; Haatmilao is not run by or on behalf of AIUB.</li>
        </Part>

        <Part title="Questions">
          <li>
            Ask the team through the competition organisers, or on the project page:{' '}
            <a
              href="https://github.com/niloypaul17/Idea-Prototyping-and-App-Showcasing"
              className="font-medium text-accent-strong hover:underline"
              target="_blank"
              rel="noreferrer"
            >
              GitHub
            </a>
            .
          </li>
        </Part>
      </div>
    </div>
  )
}

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="text-[17px] font-semibold text-ink-950">{title}</h2>
      <ul className="mt-2 list-disc space-y-1.5 pl-5 text-[15px] leading-6 text-ink-700 marker:text-ink-300">
        {children}
      </ul>
    </section>
  )
}
