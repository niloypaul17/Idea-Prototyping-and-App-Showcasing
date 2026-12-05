// Privacy policy (/privacy, public): what Haatmilao stores, who can see it, which outside services get
// what, how long it is kept and how to delete it. Every line matches what the database rules really do
// (tests/sql/privacy.test.sql); change both together.
import { LegalPage, Part, ProjectLink } from '../components/LegalPage'

export default function Privacy() {
  return (
    <LegalPage
      title="Privacy policy"
      intro={
        <>
          What Haatmilao keeps about you, who can see it and how to remove it. Haatmilao is a student
          prototype in testing, run by Arnob Sarker Supta and Niloy Paul.
        </>
      }
      other={{ to: '/terms', label: 'Terms and conditions' }}
    >
      <Part title="What we store">
        <li>Your account: email, name, and the profile you fill in (bio, skills).</li>
        <li>What you post and do: requests, chats and photos you send, ratings, trips you save, tours, game plays, applications and CVs you upload.</li>
        <li>Location only when you share it: others see an area of about 200 m; the exact spot goes only to the person you are matched with.</li>
        <li>What you type or say to the AI assistant, to keep it safe and to measure it for the competition. Voice clips are turned into text and not kept.</li>
      </Part>

      <Part title="Who sees what">
        <li>Your credit balance, email, chats, trips, exact location and CVs are private to you (and the person in that chat or help).</li>
        <li>A CV you send is seen only by you and the person who posted that listing.</li>
        <li>Admins see only what someone reported (the reported words) and public profiles, never your chats or private details. People who report stay anonymous.</li>
      </Part>

      <Part title="Outside services">
        <li>Supabase keeps the accounts and data; Vercel serves the app. Both on their free plans.</li>
        <li>To answer, the AI assistant sends your message (and voice, if you use it) to Google Gemini, or to Groq as a backup.</li>
        <li>Map pictures come from OpenStreetMap; place search sends the words you type to it.</li>
        <li>No ads, no tracking, no analytics, and we never sell or share your data.</li>
      </Part>

      <Part title="On your device">
        <li>The app saves your sign-in, theme and a few settings in your browser's storage. No advertising cookies.</li>
        <li>The installed app keeps a copy of its own files and map pictures for offline use.</li>
      </Part>

      <Part title="How long and how to delete">
        <li>Data is kept while your account exists. Delete it any time in Settings, Delete my account: your profile, posts, chats, photos and CVs are removed.</li>
        <li>People you helped keep their own history, without your name.</li>
        <li>Records of the AI assistant are kept until the competitions end.</li>
      </Part>

      <Part title="How we protect it">
        <li>Every table has database rules that let each person read only what they should.</li>
        <li>Secret keys stay on the server, never in the app.</li>
        <li>No system is perfectly secure. If you find a problem, tell us and we will fix it.</li>
      </Part>

      <Part title="Questions">
        <li>
          Ask the team through the competition organisers, or on the project page: <ProjectLink />.
        </li>
      </Part>
    </LegalPage>
  )
}
