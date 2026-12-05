// Terms and conditions (/terms, public). Honest expectations for a student prototype in testing: no
// warranty, credits are not money, safety rules, what is not allowed, and the open-source parts it
// uses. What we store and who sees it is on the separate privacy page (/privacy, Privacy.tsx).
import { LegalPage, Part, ProjectLink } from '../components/LegalPage'

export default function Terms() {
  return (
    <LegalPage
      title="Terms and conditions"
      intro={
        <>
          Haatmilao is a student prototype made by Arnob Sarker Supta and Niloy Paul for the JARVIS 5.0 and
          ICRPSET 2026 competitions. It is in testing: it is not a company or a public service, and
          registration is closed. By using it you agree to these terms.
        </>
      }
      other={{ to: '/privacy', label: 'Privacy policy' }}
    >
      <Part title="Testing, no promises">
        <li>The app is provided as it is, for testing and demonstration. It may change, stop working or lose data at any time.</li>
        <li>We give no guarantee that it is correct, available or fit for any purpose, and we are not responsible for any loss that comes from using it, as far as the law allows.</li>
        <li>The people, requests, listings and numbers you see are demo data made up for the test.</li>
        <li>Meant for adults (18 or older).</li>
      </Part>

      <Part title="Your account">
        <li>Keep your password to yourself. You are responsible for what is done with your account.</li>
        <li>Use your real name. One account per person.</li>
        <li>You can delete your account at any time in Settings, Delete my account.</li>
      </Part>

      <Part title="Time credits are not money">
        <li>Credits only count minutes of help between members. They have no money value and can't be bought, sold, exchanged or cashed out.</li>
        <li>Nothing in Haatmilao is a payment service. Never pay anyone because of something you saw here.</li>
        <li>Game points, streaks and badges are for fun. Plays made by scripts or bots don't count and can lead to a ban.</li>
      </Part>

      <Part title="Be safe">
        <li>Help happens between people, not by us. You decide whom you meet and what you do; meet in public places.</li>
        <li>In an emergency call 999. For blood requests, confirm with the hospital before going.</li>
        <li>The AI assistant can be wrong. Check anything important yourself.</li>
      </Part>

      <Part title="Not allowed">
        <li>Cash, weapons, drugs, other people's documents, harassment, scams, or anything illegal.</li>
        <li>Trying to break into accounts, read other people's data, or overload the app.</li>
        <li>Report anything wrong with the flag button; admins can hide it or ban the account.</li>
      </Part>

      <Part title="Built with free, open-source parts">
        <li>React, React Router, Supabase JS (MIT), Leaflet (BSD), React Leaflet (Hippocratic License 2.1), lucide icons (ISC), jsQR (Apache 2.0), qrcode and browser-image-compression (MIT).</li>
        <li>Fonts: Inter Tight and JetBrains Mono (SIL Open Font License).</li>
        <li>Map data © OpenStreetMap contributors (ODbL). The Haatmilao name, logo and icons are our own.</li>
        <li>"AIUB Campus" is a demo circle for students; Haatmilao is not run by or on behalf of AIUB.</li>
      </Part>

      <Part title="Questions">
        <li>
          Ask the team through the competition organisers, or on the project page: <ProjectLink />.
        </li>
      </Part>
    </LegalPage>
  )
}
