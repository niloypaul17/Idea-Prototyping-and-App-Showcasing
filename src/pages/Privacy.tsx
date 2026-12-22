// Privacy policy (/privacy, public): what Haatmilao stores, who can see it, which outside services get
// what, how long it is kept and how to delete it. Every line matches what the database rules really do
// (tests/sql/privacy.test.sql, final_features.test.sql); change both together.
import { ContactLink, LegalPage, Part } from '../components/LegalPage'

export default function Privacy() {
  return (
    <LegalPage
      title="Privacy policy"
      intro={<>What Haatmilao keeps about you, who can see it and how to remove it.</>}
      other={{ to: '/terms', label: 'Terms and conditions' }}
    >
      <Part title="What we store">
        <li>Your account: email, name, date of birth and mobile number (you can add these later if you sign in with Google), city if you give it, the date you accepted these terms, your colour theme, and the profile you fill in (bio, skills, CV).</li>
        <li>What you choose to add: a cover photo, work or study, town and links on your profile; on posts and stories, a place name (typed or searched with OpenStreetMap, no map position is saved), hashtags, tagged people and events. Haatmilao AI checks photos, videos and stories before others see them; for a post that is words only you choose whether it is checked. A private account hides the profile details and links from strangers; the cover photo, like your profile photo, can be seen by signed-in people.</li>
        <li>What you post and do: requests, chats, tour messages with their photos, voice notes and files, check-ins on a tour map, ratings, trips, game plays, listings with their photos, and applications.</li>
        <li>Location only when you share it: others see an area of about 200 m; the exact spot goes only to the person you are matched with, or to your tour group when you check in.</li>
        <li>What you type or say to Haatmilao AI, to answer you and to keep it safe. Voice clips are turned into text and not kept. Attempts to misuse the AI are flagged for the admins.</li>
        <li>Messages you send with the contact form, and the devices you turn notifications on for.</li>
        <li>Which communities you joined. What you post in a community is seen by its members; your profile photo and first name are shown next to it.</li>
        <li>Games you upload (the game, its pictures and any download file), and your votes, reports and plays.</li>
      </Part>

      <Part title="Who sees what">
        <li>Your date of birth, mobile number, city, Shabash points total, email, chats, trips, exact location and CV are private to you. Main admins can see your birth date, mobile and city only to deal with a report or a safety problem.</li>
        <li>A CV you send is seen only by you and the person who posted that listing.</li>
        <li>A to-let chat is seen only by the person who asked and the person who posted the ad. It is kept by Haatmilao and is not end-to-end locked. A poster can choose to show a Call button: their saved mobile number is then given to a signed-in member only when that member taps it (20 times an hour at most), and the number is never written in the ad.</li>
        <li>Comments and star ratings on a community game are visible to signed-in members, with your name. You can delete your own comment.</li>
        <li>Tour chats work like a normal group chat: only the people in that tour can read them (and people who leave or are removed lose access), and someone who joins sees the whole history. They are kept by Haatmilao and are not end-to-end encrypted, so Haatmilao admins with database access could read them; do not send passwords or bank details. Notifications say only that there is a new message. A message you send to @haatmilaoai also goes to the AI to be answered. A tour's map and plan are seen only by the people in that tour. Voice and video calls are encrypted between the phones.</li>
        <li>People who report stay anonymous.</li>
      </Part>

      <Part title="Who can read a tour chat">
        <li>Access is decided by the database: a message, photo, voice note or file can be opened only by someone who is a member of that tour at that moment.</li>
        <li>Everything travels over HTTPS and is stored by Supabase, which encrypts it at rest. It is not end-to-end encrypted, so there is no key to wait for: a new member reads the old messages at once.</li>
        <li>Anyone who was in the chat can still keep what they already saw, for example in a screenshot. Messages from before 22 December 2026 were locked with the old end-to-end system and can no longer be opened.</li>
      </Part>

      <Part title="Outside services">
        <li>Supabase keeps the accounts, data and files; Vercel serves the app.</li>
        <li>To answer, Haatmilao AI sends your message (and voice, if you use it) to Google Gemini, or to Groq as a backup.</li>
        <li>Before answering, Haatmilao AI looks up a few short notes about how the app works, and, only when you ask about open requests, the titles and categories of requests you can already see. It never reads other people's messages, exact spots, tour chats or private details. Google's free Gemini tier may use what is sent to it to improve its products, so do not type phone numbers, addresses or other private details into the AI.</li>
        <li>If you sign in with Google, Google tells us your name and email.</li>
        <li>A download file of a game you upload (zip or apk) may be sent to VirusTotal to be scanned for viruses. Browser games are never sent; they run in a sandbox with no network.</li>
        <li>Map pictures come from OpenStreetMap and CARTO (and OpenFreeMap for the 3D hotel map); place and hotel search send the words you type and the area you look at to OpenStreetMap services. Hotel booking buttons open other websites (Booking.com, Agoda, Trip.com, Google Hotels); we send them only the hotel name and your dates, and those sites have their own rules.</li>
        <li>Notifications go through your browser's push service (Google, Apple or Mozilla), which sees only that a message is sent.</li>
        <li>No ads, no tracking, no analytics, and we never sell or share your data.</li>
      </Part>

      <Part title="Emails">
        <li>We email you only codes (sign-up, password reset, email change) and, if you allow it in Settings, important account news. Each email has a link to turn updates off.</li>
        <li>Every code works for 5 minutes and only once.</li>
      </Part>

      <Part title="On your device">
        <li>Profile photos are kept in a public folder: anyone who has the link to a photo can open it.</li>
        <li>The app saves your sign-in, theme and a few settings in your browser's storage. No advertising cookies.</li>
        <li>The installed app keeps a copy of its own files and map pictures for offline use.</li>
        <li>Each phone or browser makes its own key for tour chats. The secret half never leaves that device, so on a new phone a tour member shares the chat with it the next time they open the tour.</li>
      </Part>

      <Part title="How long and how to delete">
        <li>Data is kept while your account exists. Delete it any time in Settings, Delete my account: your profile, private details, posts, chats, photos, files and CVs are removed.</li>
        <li>Deleting a listing deletes its photos and the chats about it. Deleting a tour or its chat deletes its files.</li>
        <li>People you helped keep their own history, without your name.</li>
      </Part>

      <Part title="How we protect it">
        <li>Every table has database rules that let each person read only their own rows; this is checked by automatic tests.</li>
        <li>Passwords are stored only as secure hashes. Secret keys stay on the server, never in the app.</li>
        <li>No system is perfectly secure. If you find a problem, tell us and we will fix it.</li>
      </Part>

      <Part title="Younger users">
        <li>Haatmilao is for people 13 or older. If you are under 18, use it with a parent or guardian's permission.</li>
        <li>If you believe a child under 13 has an account, write to us and we will delete it.</li>
      </Part>

      <Part title="Questions">
        <li>
          Write to <ContactLink /> or use the contact form. You can ask for a copy of your data or for it to be deleted.
        </li>
      </Part>
    </LegalPage>
  )
}
