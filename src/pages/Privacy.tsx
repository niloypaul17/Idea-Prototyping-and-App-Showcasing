// Privacy policy (/privacy, public): what Haatmilao stores, who can see it, which outside services get
// what, how long it is kept and how to delete it. Every line matches what the database rules really do
// (tests/sql/privacy.test.sql, final_features.test.sql); change both together.
import { ContactLink, LegalPage, Part } from '../components/LegalPage'
import { t } from '../lib/i18n'

export default function Privacy() {
  return (
    <LegalPage
      title={t('Privacy policy')}
      intro={<>{t('What Haatmilao keeps about you, who can see it and how to remove it.')}</>}
      other={{ to: '/terms', label: 'Terms and conditions' }}
    >
      <Part title={t('What we store')}>
        <li>{t('Your account: email, name, date of birth and mobile number (you can add these later if you sign in with Google), city if you give it, the date you accepted these terms, your colour theme, and the profile you fill in (bio, skills, CV).')}</li>
        <li>{t('What you choose to add: a cover photo, work or study, town and links on your profile; on posts and stories, a place name (typed or searched with OpenStreetMap, no map position is saved), hashtags, tagged people and events. Haatmilao AI checks photos, videos and stories before others see them; a post that is words only is not checked. A private account hides the profile details and links from strangers; the cover photo, like your profile photo, can be seen by signed-in people.')}</li>
        <li>{t('When someone shares a link, people without an account can open that one thing and only look at it: a public post, an open event, a job, a room, a game, or the title of a help request that is open to people nearby. Posts for your community or handshakes, and posts of private accounts, stay closed.')}</li>
        <li>{t('What you post and do: requests, chats, tour messages with their photos, voice notes and files, check-ins on a tour map, ratings, trips, game plays, listings with their photos, and applications.')}</li>
        <li>{t('Location only when you share it: others see an area of about 200 m; the exact spot goes only to the person you are matched with, or to your tour group when you check in.')}</li>
        <li>{t('The temperature on Home: if you allow location, a rough place (about 11 km) is sent without your name to our server and from there to MET Norway. We do not save it. Without it your city is used. Weather data from MET Norway.')} <a className="underline" href="https://api.met.no/" target="_blank" rel="noopener noreferrer">api.met.no</a></li>
        <li>{t('Trips you record on a tour’s map: your position while you record, kept only on your phone. If you press Share with the group, the route (without the first and last 200 m), the times and how you travelled go to that tour. Only the people in the tour see it. It is deleted when you delete it, leave the tour or delete your account.')}</li>
        <li>{t('What you type or say to Haatmilao AI, to answer you and to keep it safe. Voice clips are turned into text and not kept. Attempts to misuse the AI are flagged for the admins.')}</li>
        <li>{t('Messages you send with the contact form, and the devices you turn notifications on for.')}</li>
        <li>{t('Which communities you joined. What you post in a community is seen by its members; your profile photo and first name are shown next to it.')}</li>
        <li>{t('Games you upload (the game, its pictures and any download file), and your votes, reports and plays.')}</li>
      </Part>

      <Part title={t('Who sees what')}>
        <li>{t('Your date of birth, mobile number, city, Shabash points total, email, chats, trips, exact location and CV are private to you. Main admins can see your birth date, mobile and city only to deal with a report or a safety problem.')}</li>
        <li>{t('A CV you send is seen only by you and the person who posted that listing.')}</li>
        <li>{t('A to-let chat is seen only by the person who asked and the person who posted the ad. It is kept by Haatmilao and is not end-to-end locked. A poster can choose to show a Call button: their saved mobile number is then given to a signed-in member only when that member taps it (20 times an hour at most), and the number is never written in the ad.')}</li>
        <li>{t('Comments and star ratings on a community game are visible to signed-in members, with your name. You can delete your own comment.')}</li>
        <li>{t('Tour chats are end-to-end encrypted: messages, photos, voice notes and files are locked on your phone before they are sent, and only the phones of people in that tour can open them. We store only the locked copy and cannot read it, and notifications say only that there is a new message. A message you send to @haatmilaoai is the exception: it goes to the AI to be answered, and the AI\'s answers are not encrypted. A tour\'s map and plan are seen only by the people in that tour.')}</li>
        <li>{t('People who report stay anonymous.')}</li>
      </Part>

      <Part title={t('How tour chat is locked')}>
        <li>{t('A tour has a chat key (AES-256). Your phone locks each message, photo, voice note and file with it before sending, and the server keeps only the locked copy.')}</li>
        <li>{t('The key itself is locked separately for each member\'s phone, so the server cannot open it. If you join with the invite link, the link carries a secret after the "#" (browsers never send that part to any server) that opens the old messages on your phone at once. Share the link only with people you want in the chat.')}</li>
        <li>{t('When someone leaves, the old link stops working and a new key is made. Anyone who was in the chat can still read what they already received.')}</li>
        <li>{t('Private chats between two people who shook hands are locked the same way. We can see who talked to whom and when, because the server has to deliver the messages, but not what was said. Haatmilao AI has no access to them.')}</li>
        <li>{t('Your recovery code is made on your phone and we never receive it. We keep a copy of your backup key that only that code can open. Without the code and without your old phone, nobody can open your old messages.')}</li>
        <li>{t('We do not use the Signal app or its protocol. This is our own use of standard browser cryptography, and it has not had an outside security audit.')}</li>
      </Part>

      <Part title={t('Outside services')}>
        <li>{t('Supabase keeps the accounts, data and files; Vercel serves the app.')}</li>
        <li>{t('To answer, Haatmilao AI sends your message (and voice, if you use it) to Google Gemini, or to Groq as a backup.')}</li>
        <li>{t('Before answering, Haatmilao AI looks up a few short notes about how the app works, and, only when you ask about open requests, the titles and categories of requests you can already see. It never reads other people\'s messages, exact spots, tour chats or private details. Google\'s free Gemini tier may use what is sent to it to improve its products, so do not type phone numbers, addresses or other private details into the AI.')}</li>
        <li>{t('If you sign in with Google, Google tells us your name and email.')}</li>
        <li>{t('A download file of a game you upload (zip or apk) may be sent to VirusTotal to be scanned for viruses. Browser games are never sent; they run in a sandbox with no network.')}</li>
        <li>{t('Map pictures come from OpenStreetMap and CARTO (and OpenFreeMap for the 3D hotel and tour maps); place and hotel search send the words you type and the area you look at to OpenStreetMap services. Hotel booking buttons open other websites (Booking.com, Agoda, Trip.com, Google Hotels); the link carries only the hotel or town name, your dates and the number of guests, and those sites have their own rules. To show live prices, our server sends the hotel’s public name and place, your dates and the number of guests to Xotelo (a free price service), with nothing about you. Ticket buttons open the railway, Shohoz, bdtickets, Google Flights or GoZayaan sites; the link carries only the cities and dates you chose.')}</li>
        <li>{t('Songs play straight from Wikimedia Commons. When you play one, or open a story that has one, their servers see your internet address, like any website you visit; we send nothing else about you.')}</li>
        <li>{t('Notifications go through your browser\'s push service (Google, Apple or Mozilla), which sees only that a message is sent.')}</li>
        <li>{t('No ads, no tracking, no analytics, and we never sell or share your data.')}</li>
      </Part>

      <Part title={t('Emails')}>
        <li>{t('We email you only codes (sign-up, password reset, email change) and, if you allow it in Settings, important account news. Each email has a link to turn updates off.')}</li>
        <li>{t('Every code works for 5 minutes and only once.')}</li>
      </Part>

      <Part title={t('On your device')}>
        <li>{t('Profile photos are kept in a public folder: anyone who has the link to a photo can open it.')}</li>
        <li>{t('The app saves your sign-in, theme and a few settings in your browser\'s storage. No advertising cookies.')}</li>
        <li>{t('The installed app keeps a copy of its own files and map pictures for offline use.')}</li>
        <li>{t('Each phone or browser makes its own key for tour chats. The secret half never leaves that device, so on a new phone a tour member shares the chat with it the next time they open the tour.')}</li>
      </Part>

      <Part title={t('How long and how to delete')}>
        <li>{t('Data is kept while your account exists. Delete it any time in Settings, Delete my account: your profile, private details, posts, chats, photos, files and CVs are removed.')}</li>
        <li>{t('Deleting a listing deletes its photos and the chats about it. Deleting a tour or its chat deletes its files.')}</li>
        <li>{t('Photos of a relay are deleted 30 days after they were taken, once the relay is over and no theft report about it is open. Files of a game that was not accepted are deleted after 30 days, and files no game uses any more after 2 days.')}</li>
        <li>{t('People you helped keep their own history, without your name.')}</li>
      </Part>

      <Part title={t('How we protect it')}>
        <li>{t('Every table has database rules that let each person read only their own rows; this is checked by automatic tests.')}</li>
        <li>{t('Passwords are stored only as secure hashes. Secret keys stay on the server, never in the app.')}</li>
        <li>{t('No system is perfectly secure. If you find a problem, tell us and we will fix it.')}</li>
      </Part>

      <Part title={t('Younger users')}>
        <li>{t('Haatmilao is for people 13 or older. If you are under 18, use it with a parent or guardian\'s permission.')}</li>
        <li>{t('If you believe a child under 13 has an account, write to us and we will delete it.')}</li>
      </Part>

      <Part title={t('Questions')}>
        <li>
          {t('Write to')} <ContactLink /> {t('or use the contact form. You can ask for a copy of your data or for it to be deleted.')}
        </li>
      </Part>
    </LegalPage>
  )
}
